<?php

declare(strict_types=1);

namespace App\Domain\Reporting\Export;

use App\Domain\Access\Models\Mda;
use App\Domain\Programme\Models\Programme;
use App\Domain\Reporting\Export\Charts\SvgChart;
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

    /**
     * The state's areas shaded pale to dark by a count of people, in classes of roughly
     * equal size so the map separates areas however the counts are spread.
     *
     * @param  list<array{code: string, name: string, geometry: mixed}>  $boundaries
     * @param  array<array-key, int>  $counts  people, by boundary code
     * @return array{0: array{uri: string, width: int, height: int}|null, 1: list<array{label: string, value: string, color: string}>}
     */
    private function shadedMap(array $boundaries, array $counts, string $none, int $height): array
    {
        $ramp = ['#B3C97C', '#7F9E3C', '#33480F'];
        $blank = '#E3E5DC';
        $count = fn (array $boundary): int => $this->drawn($counts[$boundary['code']] ?? 0);

        $values = array_values(array_filter(array_map($count, $boundaries)));
        sort($values);
        $starts = [];
        foreach (array_keys($ramp) as $i) {
            if ($values !== []) {
                $starts[] = $values[intdiv($i * count($values), count($ramp))];
            }
        }
        $starts = array_values(array_unique($starts));
        $shades = array_slice($ramp, count($ramp) - count($starts));

        $areas = array_fill(0, count($starts), 0);
        $shapes = [];
        foreach ($boundaries as $boundary) {
            $class = null;
            foreach ($starts as $i => $from) {
                $class = $count($boundary) >= $from ? $i : $class;
            }
            if ($class !== null) {
                $areas[$class]++;
            }
            $geometry = is_string($boundary['geometry']) ? (array) json_decode($boundary['geometry'], true) : (array) $boundary['geometry'];
            $shapes[] = ['geometry' => $geometry, 'color' => $class === null ? $blank : $shades[$class]];
        }

        $items = [];
        foreach (array_reverse($starts, true) as $i => $from) {
            $to = isset($starts[$i + 1]) ? $starts[$i + 1] - 1 : null;
            $range = match ($to) {
                null => number_format($from).' or more',
                $from => number_format($from),
                default => number_format($from).'–'.number_format($to),
            };
            $items[] = ['label' => "{$range} people", 'value' => $this->areaCount($areas[$i]), 'color' => $shades[$i]];
        }
        $items[] = ['label' => $none, 'value' => $this->areaCount(count($boundaries) - count($values)), 'color' => $blank];

        return [SvgChart::map($shapes, 320, $height), $items];
    }

    /** What a mark is drawn from: a withheld count is drawn as the smallest one possible. */
    private function drawn(int $count): int
    {
        return $this->held($count) ? 1 : $count;
    }

    private function areaCount(int $count): string
    {
        return $count.' '.Str::plural('area', $count);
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

    /** For a withheld count, the ceiling of its share and never the share itself. */
    private function shareOfPeople(int $part, int $whole): string
    {
        if ($part === 0 || $whole <= 0) {
            return '0%';
        }
        if ($this->held($part)) {
            return 'Under '.(int) min(100, ceil((int) $this->minimum / $whole * 100)).'%';
        }
        $share = (int) round($part / $whole * 100);

        return $share === 0 ? 'Under 1%' : "{$share}%";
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
