<?php

declare(strict_types=1);

namespace Tests\Feature\Registry;

use App\Domain\Access\Models\Mda;
use App\Domain\Audit\Models\AuditLog;
use App\Domain\Registry\Enums\ImportStatus;
use App\Domain\Registry\Enums\RegistrationSource;
use App\Domain\Registry\Models\Beneficiary;
use App\Domain\Registry\Models\ImportBatch;
use App\Domain\Registry\Models\ImportRow;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

/**
 * Filling in birth dates lost by earlier Excel imports. The command writes to real
 * people, so most of these tests are about what it refuses to touch.
 */
class RecoverBirthDatesTest extends TestCase
{
    use RefreshDatabase;

    private Mda $mda;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->mda = Mda::factory()->create();
    }

    /**
     * A finished import of one person whose file holds $cell as the birth date.
     *
     * @param  array<string, mixed>  $person
     * @param  array<string, mixed>  $payload
     */
    private function imported(string|float|null $cell, array $person = [], array $payload = [], bool $withFile = true): Beneficiary
    {
        $batch = ImportBatch::create([
            'owner_mda_id' => $this->mda->id,
            'original_filename' => 'people.xlsx',
            'stored_path' => 'imports/'.uniqid().'.xlsx',
            'source' => RegistrationSource::Excel,
            'column_map' => ['full_name' => 'name', 'first_name' => null, 'last_name' => null, 'nin' => 'nin', 'date_of_birth' => 'date_of_birth'],
            'status' => ImportStatus::Completed,
        ]);

        if ($withFile) {
            $book = new Spreadsheet;
            $sheet = $book->getActiveSheet();
            $sheet->fromArray([['Name', 'NIN', 'Date of Birth'], ['Ada Okoye', '22200000011', $cell]]);
            if (is_float($cell)) {
                $sheet->getStyle('C2')->getNumberFormat()->setFormatCode('dd/mm/yyyy');
            }
            Storage::disk('local')->makeDirectory('imports');
            (new Xlsx($book))->save(Storage::disk('local')->path($batch->stored_path));
        }

        $beneficiary = Beneficiary::factory()->create([
            'owner_mda_id' => $this->mda->id,
            'first_name' => 'Ada',
            'last_name' => 'Okoye',
            'date_of_birth' => null,
            'import_batch_id' => $batch->id,
            ...$person,
        ]);

        ImportRow::create([
            'import_batch_id' => $batch->id,
            'row_number' => 1,
            'payload' => ['first_name' => 'Ada', 'last_name' => 'Okoye', 'nin' => '22200000011', 'date_of_birth' => null, ...$payload],
            'is_valid' => true,
            'beneficiary_id' => $beneficiary->id,
        ]);

        return $beneficiary;
    }

    private function excelDate(string $date = '1978-05-17'): float
    {
        return (float) Date::PHPToExcel(new \DateTimeImmutable($date));
    }

    private function dobAfterApply(Beneficiary $beneficiary): ?string
    {
        $this->artisan('registry:recover-birth-dates --apply')->assertExitCode(0);

        return Beneficiary::withTrashed()->findOrFail($beneficiary->id)->date_of_birth?->toDateString();
    }

    public function test_it_fills_in_the_date_updates_the_matching_key_and_audits(): void
    {
        $person = $this->imported($this->excelDate());

        $this->assertSame('1978-05-17', $this->dobAfterApply($person));
        $this->assertSame(Beneficiary::blockNameDobFor('Okoye', '1978-05-17'), $person->fresh()->block_name_dob);
        $this->assertSame(1, AuditLog::where('action', 'beneficiary.updated')->where('entity_id', $person->id)->count());

        $summary = AuditLog::where('action', 'registry.birth_dates_recovered')->sole();
        $this->assertSame(1, $summary->after['recovered']);

        $this->artisan('registry:recover-birth-dates --apply')
            ->expectsOutputToContain('No imported people are missing')
            ->assertExitCode(0);
    }

    public function test_without_apply_it_only_reports(): void
    {
        $person = $this->imported($this->excelDate());

        $this->artisan('registry:recover-birth-dates')
            ->expectsOutputToContain('1 birth dates would be filled in')
            ->assertExitCode(0);

        $this->assertNull($person->fresh()->date_of_birth);
        $this->assertSame(0, AuditLog::where('action', 'registry.birth_dates_recovered')->count());
    }

    public function test_an_existing_date_is_never_changed(): void
    {
        $this->assertSame('1990-01-01', $this->dobAfterApply($this->imported($this->excelDate(), ['date_of_birth' => '1990-01-01'])));
    }

    public function test_a_date_removed_after_the_import_stays_removed(): void
    {
        $this->assertNull($this->dobAfterApply($this->imported($this->excelDate(), payload: ['date_of_birth' => '1978-05-17'])));
    }

    public function test_a_row_that_is_not_the_imported_person_is_skipped(): void
    {
        $this->assertNull($this->dobAfterApply($this->imported($this->excelDate(), payload: ['first_name' => 'Bala'])));
        $this->assertNull($this->dobAfterApply($this->imported($this->excelDate(), payload: ['nin' => '22200000099'])));
    }

    public function test_a_missing_or_impossible_date_is_skipped(): void
    {
        $this->assertNull($this->dobAfterApply($this->imported(null)));
        $this->assertNull($this->dobAfterApply($this->imported('not known')));
        $this->assertNull($this->dobAfterApply($this->imported($this->excelDate('2090-01-01'))));
    }

    public function test_anonymised_and_deleted_people_are_left_alone(): void
    {
        $anonymised = $this->imported($this->excelDate(), ['anonymized_at' => now()]);
        $deleted = $this->imported($this->excelDate());
        $deleted->delete();

        $this->assertNull($this->dobAfterApply($anonymised));
        $this->assertNull($this->dobAfterApply($deleted));
    }

    public function test_a_missing_or_broken_file_does_not_stop_the_other_batches(): void
    {
        $missing = $this->imported(null, withFile: false);
        $broken = $this->imported(null);
        Storage::disk('local')->put(ImportBatch::findOrFail($broken->import_batch_id)->stored_path, 'not a workbook');
        $good = $this->imported($this->excelDate());

        $this->assertSame('1978-05-17', $this->dobAfterApply($good));
        $this->assertNull($missing->fresh()->date_of_birth);
        $this->assertNull($broken->fresh()->date_of_birth);
    }

    public function test_it_can_be_limited_to_one_batch(): void
    {
        $chosen = $this->imported($this->excelDate());
        $other = $this->imported($this->excelDate());

        $this->artisan('registry:recover-birth-dates', ['--apply' => true, '--batch' => $chosen->import_batch_id])->assertExitCode(0);

        $this->assertNotNull($chosen->fresh()->date_of_birth);
        $this->assertNull($other->fresh()->date_of_birth);
        $this->artisan('registry:recover-birth-dates --batch=nonsense')->assertExitCode(1);
    }
}
