<?php

declare(strict_types=1);

namespace App\Domain\Reporting\Export;

use App\Domain\Reporting\Export\Contracts\ReportExporter;
use Dompdf\Dompdf;
use Dompdf\Options;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\View;

/**
 * Branded PDF export (PRD FR-RPT-03) via Dompdf, rendering the design-system report
 * template (`resources/views/reports/pdf.blade.php`): the state crest on a forest
 * letterhead, then the figures and the table.
 *
 * The platform's fonts are read from `resources/fonts`, already measured, so nothing is
 * fetched or registered while rendering. DejaVu Sans covers the letters they lack.
 */
class PdfExporter implements ReportExporter
{
    /** A table with more columns than this is laid on its side. */
    private const PORTRAIT_COLUMNS = 8;

    /**
     * The most table cells one file holds. Dompdf keeps the whole document in memory: this
     * many take about 260 MB of the 512 MB allowed, and 9,000 run out. A longer list is cut
     * short and says so; CSV and Excel carry every row.
     */
    private const MAX_CELLS = 4000;

    public function format(): ReportFormat
    {
        return ReportFormat::Pdf;
    }

    public function render(ReportData $data): string
    {
        $html = View::make('reports.pdf', [
            'data' => $data,
            'rows' => array_slice($data->rows, 0, self::rowLimit(count($data->columns))),
            'crest' => $this->crest(),
        ])->render();

        $options = new Options;
        $options->set('defaultFont', 'DejaVu Sans');
        $options->set('isRemoteEnabled', false);
        $options->set('fontDir', resource_path('fonts'));
        $options->set('fontCache', storage_path('framework/cache'));

        $dompdf = new Dompdf($options);
        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4', count($data->columns) > self::PORTRAIT_COLUMNS ? 'landscape' : 'portrait');
        $dompdf->render();

        // Written after rendering, once the number of pages is known.
        $canvas = $dompdf->getCanvas();
        $metrics = $dompdf->getFontMetrics();
        $font = $metrics->getFont('Hanken Grotesk');
        $pages = $canvas->get_page_count();
        $right = $canvas->get_width() - 27 - $metrics->getTextWidth("Page {$pages} of {$pages}", $font, 7);
        $canvas->page_text($right, $canvas->get_height() - 32, 'Page {PAGE_NUM} of {PAGE_COUNT}', $font, 7, [0.32, 0.34, 0.29]);

        return (string) $dompdf->output();
    }

    /** A date or a timestamp as a reader writes it; anything else as it came. */
    public static function readable(string $value): string
    {
        return match (1) {
            preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) => Carbon::parse($value)->format('j M Y'),
            preg_match('/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/', $value) => Carbon::parse($value)->format('j M Y, H:i'),
            default => $value,
        };
    }

    /** How many rows of this many columns one file holds. */
    public static function rowLimit(int $columns): int
    {
        return intdiv(self::MAX_CELLS, max(1, $columns));
    }

    /**
     * The crest, inlined. Remote loading stays off — a report renderer that fetches URLs
     * is a server-side request forgery surface — so the image travels inside the HTML.
     *
     * Dompdf cannot place a PNG without the GD extension, and it fails the whole render
     * when it tries. A missing logo must never cost someone their export, so without GD
     * the letterhead goes without it and the report is otherwise unchanged.
     */
    private function crest(): ?string
    {
        $path = resource_path('brand/jigawa-crest.png');

        if (! $this->canEmbedImages() || ! is_file($path)) {
            return null;
        }

        return 'data:image/png;base64,'.base64_encode((string) file_get_contents($path));
    }

    /** Whether this PHP can rasterise an image into a PDF. */
    protected function canEmbedImages(): bool
    {
        return extension_loaded('gd');
    }
}
