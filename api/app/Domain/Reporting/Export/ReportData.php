<?php

declare(strict_types=1);

namespace App\Domain\Reporting\Export;

use Illuminate\Support\Carbon;

/**
 * Format-agnostic report payload built by a report definition from the aggregation
 * layer. Every exporter (CSV/Excel/PDF) renders the same `ReportData`, so the three
 * formats always agree. Cells are read through {@see self::cell()}, which masks any
 * column marked sensitive — sensitive values never reach an exporter unmasked.
 */
final readonly class ReportData
{
    /**
     * @param  list<ReportColumn>  $columns
     * @param  list<array<string, scalar|null>>  $rows  keyed by column key
     * @param  list<ReportSummarySection>  $summary  headline counts printed above the table
     * @param  bool  $crest  print the state crest on the Excel summary sheet; a PDF always carries it
     * @param  list<array{label: string, value: string, note?: string}>  $highlights  headline tiles
     * @param  list<ReportFigure>  $figures  chart cards, printed before the table
     * @param  string|null  $tableNote  a line under the table, for what its rows leave out
     */
    public function __construct(
        public string $reportKey,
        public string $title,
        public string $subtitle,
        public string $scopeLabel,
        public Carbon $generatedAt,
        public array $columns,
        public array $rows,
        public array $summary = [],
        public bool $crest = false,
        public array $highlights = [],
        public array $figures = [],
        public ?string $tableNote = null,
    ) {}

    /**
     * Figures grouped into printed rows: a wide figure alone, the rest two to a row, in the
     * order given. A wide one that would split a pair follows it instead, so no card is left
     * beside an empty half page.
     *
     * @return list<list<ReportFigure>>
     */
    public function figureRows(): array
    {
        $rows = [];
        $pair = [];
        $waiting = [];

        foreach ($this->figures as $figure) {
            if ($figure->wide) {
                if ($pair === []) {
                    $rows[] = [$figure];
                } else {
                    $waiting[] = [$figure];
                }

                continue;
            }

            $pair[] = $figure;
            if (count($pair) === 2) {
                $rows = [...$rows, $pair, ...$waiting];
                $pair = $waiting = [];
            }
        }

        return $pair === [] ? $rows : [...$rows, $pair, ...$waiting];
    }

    public function rowCount(): int
    {
        return count($this->rows);
    }

    /**
     * The display string for a cell — masked when the column is sensitive.
     *
     * @param  array<string, scalar|null>  $row
     */
    public function cell(array $row, ReportColumn $column): string
    {
        $raw = $row[$column->key] ?? '';
        $value = is_bool($raw) ? ($raw ? 'Yes' : 'No') : (string) $raw;

        return $column->sensitive ? SensitiveMasker::mask($value) : $value;
    }
}
