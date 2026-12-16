<?php

declare(strict_types=1);

namespace App\Domain\Reporting\Export;

use App\Domain\Access\Models\Mda;
use App\Domain\Programme\Models\Programme;
use App\Domain\Reporting\Support\DashboardFilter;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * The wording the PDF report builders share: how a count, an amount, a share and a filter
 * are written, so the same figure reads the same in every report.
 */
trait WritesReportFigures
{
    /** Counts of people under this are withheld; null publishes every count. */
    private ?int $minimum = null;

    /** The filters in force, in words, so the file says what it covers. */
    private function filterLabel(DashboardFilter $filter): string
    {
        $programme = null;
        if ($filter->programmeId !== null) {
            $name = Programme::query()->whereKey($filter->programmeId)->value('name');
            $programme = is_string($name) ? $name : 'Selected programme';
        }

        $period = match (true) {
            $filter->year !== null && $filter->quarter !== null => "Q{$filter->quarter} {$filter->year}",
            $filter->year !== null && $filter->month !== null => Carbon::create($filter->year, $filter->month, 1)->format('F Y'),
            $filter->year !== null => (string) $filter->year,
            $filter->quarter !== null => "Q{$filter->quarter}, all years",
            default => 'All periods',
        };

        return implode(' · ', [
            $period,
            $programme ?? 'All programmes',
            $filter->lga !== null ? Str::headline($filter->lga) : 'All LGAs',
            ...($filter->ward !== null ? [Str::headline($filter->ward)] : []),
            ...($filter->mdaId !== null ? [(string) (Mda::query()->whereKey($filter->mdaId)->value('name') ?? 'Selected agency')] : []),
        ]);
    }

    /**
     * @param  array{uri: string, width: int, height: int}|null  $chart
     * @param  list<array{label: string, value: string, color?: string}>  $items
     */
    private function figure(
        string $title,
        string $subtitle,
        ?array $chart,
        array $items,
        ?string $emptyNote,
        ?string $note = null,
        bool $wide = false,
    ): ReportFigure {
        if ($chart === null) {
            return new ReportFigure($title, $subtitle, note: $emptyNote, wide: $wide);
        }

        return new ReportFigure($title, $subtitle, $chart['uri'], $chart['width'], $chart['height'], $items, $note, $wide);
    }

    /**
     * @param  mixed  $raw
     * @return list<array{month: string, value: float}>
     */
    private function points($raw): array
    {
        return array_values(array_map(
            static fn (array $point): array => ['month' => (string) ($point['month'] ?? ''), 'value' => (float) ($point['value'] ?? 0)],
            array_slice(array_filter((array) $raw, 'is_array'), -12),
        ));
    }

    /**
     * Latest, highest and total, so the chart's shape comes with its numbers.
     *
     * @param  list<array{month: string, value: float}>  $points
     * @param  callable(float): string  $format
     * @return list<array{label: string, value: string}>
     */
    private function trendItems(array $points, callable $format): array
    {
        if ($points === []) {
            return [];
        }

        $values = array_map(static fn (array $p): float => $p['value'], $points);
        $latest = $points[count($points) - 1];
        $highest = $points[(int) array_search(max($values), $values, true)];

        return [
            $this->item('Latest, '.$this->monthLong($latest['month']), $format($latest['value'])),
            $this->item('Highest, '.$this->monthLong($highest['month']), $format($highest['value'])),
            $this->item('Last '.count($points).' months', $format(array_sum($values))),
        ];
    }

    /**
     * @param  list<array{label: string, value: int, color: string}>  $parts
     * @return list<array{label: string, value: string, color: string}>
     */
    private function shareItems(array $parts): array
    {
        $total = array_sum(array_map(static fn (array $p): int => $p['value'], $parts));

        return array_map(fn (array $part): array => [
            'label' => $part['label'],
            'value' => $this->count($part['value']).($this->held($part['value']) || $total === 0 ? '' : ' · '.round($part['value'] / $total * 100).'%'),
            'color' => $part['color'],
        ], $parts);
    }

    /** @return array{label: string, value: string} */
    private function item(string $label, string $value): array
    {
        return ['label' => $label, 'value' => $value];
    }

    private function monthLong(string $ym): string
    {
        $date = Carbon::createFromFormat('Y-m', $ym);

        return $date === null ? $ym : $date->format('M Y');
    }

    private function ratio(mixed $value): ?float
    {
        return $value === null ? null : (float) $value;
    }

    private function held(int $n): bool
    {
        return $this->minimum !== null && $this->minimum > 0 && $n > 0 && $n < $this->minimum;
    }

    private function count(mixed $n): string
    {
        $value = (int) $n;

        return $this->held($value) ? 'Under '.$this->minimum : number_format($value);
    }

    private function naira(mixed $kobo): string
    {
        return '₦'.number_format(((int) $kobo) / 100, 2);
    }

    private function percent(mixed $ratio): string
    {
        return $ratio === null ? '—' : round((float) $ratio * 100).'%';
    }
}
