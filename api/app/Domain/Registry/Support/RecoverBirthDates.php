<?php

declare(strict_types=1);

namespace App\Domain\Registry\Support;

use App\Domain\Access\Scopes\MdaScope;
use App\Domain\Audit\Models\AuditLog;
use App\Domain\Registry\Imports\Adapters\SourceAdapterRegistry;
use App\Domain\Registry\Imports\ColumnMapper;
use App\Domain\Registry\Imports\SpreadsheetReader;
use App\Domain\Registry\Models\Beneficiary;
use App\Domain\Registry\Models\ImportBatch;
use App\Domain\Registry\Models\ImportRow;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Throwable;

/**
 * Fills in birth dates that an import lost, by rereading the original uploaded files.
 *
 *   php artisan registry:recover-birth-dates            # report only
 *   php artisan registry:recover-birth-dates --apply    # write the dates
 *
 * Excel stores a date as a number with a date format on it. The importer used to read the
 * number without the format, so validation dropped it and the person was saved with no
 * date of birth. {@see SpreadsheetReader} now reads those cells properly; this command is
 * for the people imported before that.
 *
 * It only ever fills an EMPTY date of birth, and only when:
 *
 *  - the import itself had no date for that row. If it had one and the person has none,
 *    somebody removed it, and that is not ours to undo;
 *  - the row in the file still has the same name and NIN as the row that was imported;
 *  - the date passes the same rule as any other registration.
 *
 * Saved through the model so `block_name_dob` (the fuzzy matching key, FR-DUP-03) follows
 * and each change is audited. A second run finds nothing left to do.
 *
 * Reports counts only: names and birth dates are PII (Decisions §8).
 */
class RecoverBirthDates extends Command
{
    private const OUTCOMES = ['recovered', 'no_date', 'different_row', 'already_removed', 'not_saved', 'unreadable_file'];

    protected $signature = 'registry:recover-birth-dates
        {--apply : Write the dates. Without this the command only reports.}
        {--batch= : Limit to one import batch id.}';

    protected $description = 'Fill in birth dates lost by earlier Excel imports, from the original files';

    public function handle(
        SpreadsheetReader $reader,
        SourceAdapterRegistry $adapters,
        ColumnMapper $mapper,
        NormalizationService $normalizer,
    ): int {
        $apply = (bool) $this->option('apply');
        $batchId = $this->option('batch');

        if ($batchId !== null && ! Str::isUuid($batchId)) {
            $this->error('--batch must be an import batch id.');

            return self::FAILURE;
        }

        $batches = ImportBatch::query()
            ->withoutGlobalScope(MdaScope::class)
            ->whereIn('id', $this->missingDate(ImportRow::query())->select('import_batch_id'))
            ->when($batchId !== null, fn (Builder $query) => $query->whereKey($batchId))
            ->orderBy('created_at')
            ->get();

        if ($batches->isEmpty()) {
            $this->info('No imported people are missing a date of birth.');

            return self::SUCCESS;
        }

        $totals = array_fill_keys(self::OUTCOMES, 0);
        $table = [];

        foreach ($batches as $batch) {
            $counts = $this->recover($batch, $apply, $reader, $adapters, $mapper, $normalizer);
            $table[] = [$batch->id, array_sum($counts), ...array_values($counts)];

            foreach ($counts as $outcome => $count) {
                $totals[$outcome] += $count;
            }
        }

        $this->table(
            ['Import batch', 'No birth date', $apply ? 'Recovered' : 'Recoverable', 'No usable date in file', 'Row differs', 'Removed since import', 'Could not save', 'File missing or unreadable'],
            $table,
        );

        if (! $apply) {
            $this->warn("{$totals['recovered']} birth dates would be filled in. Re-run with --apply to write them.");

            return self::SUCCESS;
        }

        if ($totals['recovered'] > 0) {
            AuditLog::create([
                'actor_id' => null, // a maintenance command has no authenticated user
                'actor_mda_id' => null,
                'action' => 'registry.birth_dates_recovered',
                'entity_type' => 'beneficiary',
                'entity_id' => null,
                'before' => null,
                'after' => [...$totals, 'import_batch_id' => $batchId],
                'created_at' => now(),
            ]);
        }

        $this->info("Filled in {$totals['recovered']} birth dates.");

        return $totals['not_saved'] > 0 ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @return array<string, int> outcome => how many people
     */
    private function recover(
        ImportBatch $batch,
        bool $apply,
        SpreadsheetReader $reader,
        SourceAdapterRegistry $adapters,
        ColumnMapper $mapper,
        NormalizationService $normalizer,
    ): array {
        $counts = array_fill_keys(self::OUTCOMES, 0);
        $affected = $this->missingDate($batch->rows()->getQuery());

        try {
            $disk = Storage::disk('local');
            $fileRows = $disk->fileExists($batch->stored_path)
                ? array_column(
                    $reader->read($disk->path($batch->stored_path), pathinfo($batch->stored_path, PATHINFO_EXTENSION))['rows'],
                    'values',
                    'number',
                )
                : null;
        } catch (Throwable) {
            $fileRows = null; // one bad file must not stop the others
        }

        if ($fileRows === null) {
            $counts['unreadable_file'] = $affected->count();

            return $counts;
        }

        $adapter = $adapters->for($batch->source);
        $columnMap = $batch->column_map ?? [];
        $rule = ['date_of_birth' => BeneficiaryRules::forRegistration()['date_of_birth']];

        // By id, because applying removes rows from the set being walked.
        $affected->chunkById(500, function ($rows) use (&$counts, $apply, $fileRows, $adapter, $mapper, $columnMap, $normalizer, $rule): void {
            $people = Beneficiary::query()
                ->withoutGlobalScope(MdaScope::class)
                ->whereNull('date_of_birth')
                ->findMany($rows->pluck('beneficiary_id'))
                ->keyBy('id');

            foreach ($rows as $row) {
                /** @var ImportRow $row */
                $person = $people->get($row->beneficiary_id);
                if ($person === null) {
                    continue;
                }

                if (($row->payload['date_of_birth'] ?? null) !== null) {
                    $counts['already_removed']++;

                    continue;
                }

                $values = $fileRows[$row->row_number] ?? null;
                // The same mapping the import used (see ParseImportBatch).
                $mapped = $values === null ? [] : array_replace(
                    $adapter->map($values),
                    array_intersect_key($mapper->apply($values, $columnMap), $columnMap),
                );

                if ($values === null || ! $this->isSameRow($mapped, $row->payload, $normalizer)) {
                    $counts['different_row']++;

                    continue;
                }

                $date = $normalizer->date($mapped['date_of_birth'] ?? null);
                if (Validator::make(['date_of_birth' => $date], $rule)->fails()) {
                    $counts['no_date']++;

                    continue;
                }

                if ($apply) {
                    try {
                        $person->fill(['date_of_birth' => $date])->save();
                    } catch (Throwable) {
                        $counts['not_saved']++;

                        continue;
                    }
                }

                $counts['recovered']++;
            }
        });

        return $counts;
    }

    /**
     * Import rows whose person is live, not anonymised, and has no date of birth.
     *
     * @param  Builder<ImportRow>  $rows
     * @return Builder<ImportRow>
     */
    private function missingDate(Builder $rows): Builder
    {
        return $rows->whereHas('beneficiary', fn (Builder $person) => $person
            ->withoutGlobalScope(MdaScope::class)
            ->whereNull('date_of_birth')
            ->whereNull('anonymized_at'));
    }

    /**
     * @param  array<string, mixed>  $mapped
     * @param  array<string, mixed>  $payload
     */
    private function isSameRow(array $mapped, array $payload, NormalizationService $normalizer): bool
    {
        $name = static fn (array $values): array => [
            trim((string) ($values['first_name'] ?? '')),
            trim((string) ($values['last_name'] ?? '')),
        ];

        return $name($mapped) !== ['', '']
            && $name($mapped) === $name($payload)
            && $normalizer->identifier($mapped['nin'] ?? null) === $normalizer->identifier($payload['nin'] ?? null);
    }
}
