<?php

declare(strict_types=1);

namespace App\Domain\Reporting\Export;

use App\Domain\Reporting\Export\Charts\SvgChart;
use App\Domain\Reporting\Support\DashboardFilter;
use App\Domain\Reporting\Support\DashboardScope;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * The executive view as a PDF: how many people the state has supported, what needs
 * attention, where and on what, then every programme against its target.
 *
 * It reads the same fields as the executive pages (web/src/features/executive/model.ts),
 * in the same words, so a number quoted from the paper is the number on the screen.
 * {@see ExecutiveExportBuilder} still lists the figures as rows for CSV and Excel.
 *
 * Aggregates only. A group of people smaller than `min_cell_size` prints as "Under 5", and
 * its bar or shade is drawn as if it were one person, so neither gives the count away.
 */
class ExecutiveReportBuilder
{
    use WritesReportFigures;

    /** Chart widths in the PDF's px: inside a half-width card, and a full one. */
    private const HALF = 320;

    private const FULL = 686;

    private const NO_SUPPORT = '#E3E5DC';

    /** The web app's map ramp, pale to dark. */
    private const SHADES = ['#B3C97C', '#7F9E3C', '#33480F'];

    private const STANDING = [
        'green' => ['On track', SvgChart::STANDING_GOOD],
        'yellow' => ['Behind', SvgChart::STANDING_FAIR],
        'red' => ['Far behind', SvgChart::STANDING_POOR],
        'unrated' => ['No target', SvgChart::AXIS],
    ];

    private const ATTENTION_LIMIT = 4;

    private const ROW_LIMIT = 10;

    /**
     * @param  array<string, mixed>  $dashboard  the payload `DashboardService::forUser()` returns
     * @param  array{rows: list<array<string, mixed>>, boundaries: list<array{code: string, name: string, geometry: mixed}>}  $map
     */
    public function build(array $dashboard, DashboardFilter $filter, DashboardScope $scope, array $map): ReportData
    {
        $m = (array) ($dashboard['metrics'] ?? []);
        $this->minimum = isset($dashboard['min_cell_size']) ? (int) $dashboard['min_cell_size'] : null;

        $areas = $this->areas($map);
        $programmes = $this->programmes($m);

        return new ReportData(
            reportKey: 'executive-report',
            title: $scope->isPartner() ? 'Programmes you fund' : 'Executive report',
            subtitle: $this->filterLabel($filter),
            scopeLabel: $scope->label,
            generatedAt: Carbon::now(),
            columns: [
                new ReportColumn('programme', 'Programme'),
                new ReportColumn('reached', 'Reached', numeric: true),
                new ReportColumn('target', 'Planned', numeric: true),
                new ReportColumn('progress', 'Progress', numeric: true),
                new ReportColumn('delivered', 'Value delivered', numeric: true),
                new ReportColumn('budget', 'Budget', numeric: true),
                new ReportColumn('status', 'Standing'),
            ],
            rows: array_map(fn (array $p): array => [
                'programme' => $p['name'],
                'reached' => $this->count($p['reached']),
                'target' => $p['target'] > 0 ? number_format($p['target']) : '—',
                'progress' => $p['target'] > 0 ? $this->shareOfPeople($p['reached'], $p['target']) : '—',
                'delivered' => SvgChart::compactNaira($p['spent']),
                'budget' => $p['budget'] > 0 ? SvgChart::compactNaira($p['budget']) : '—',
                'status' => self::STANDING[$p['light']][0],
            ], $programmes),
            crest: true,
            highlights: $this->highlights($m, $areas),
            figures: array_values(array_filter([
                $this->attention($m, $areas, $programmes, $filter),
                $this->map($map, $areas),
                $this->largestAreas($areas),
                $this->agencies($m),
                $this->valueSoFar($m),
                $this->types($m),
                $this->progress($programmes),
                $this->people($m),
                $this->together($m),
                $this->records($m),
            ])),
        );
    }

    /* ------------------------------------------------------------- the figures read */

    /**
     * People supported in each area, by boundary code. Without boundaries loaded, the
     * areas are those with any record.
     *
     * @param  array{rows: list<array<string, mixed>>, boundaries: list<array{code: string, name: string, geometry: mixed}>}  $map
     * @return array<string, array{name: string, supported: int}>
     */
    private function areas(array $map): array
    {
        $supported = array_column($map['rows'], 'served', 'key');
        $names = $map['boundaries'] !== []
            ? array_column($map['boundaries'], 'name', 'code')
            : array_diff_key(array_column($map['rows'], 'name', 'key'), ['' => 0, 'unspecified' => 0]);

        $areas = [];
        foreach ($names as $code => $name) {
            $areas[(string) $code] = ['name' => (string) $name, 'supported' => (int) ($supported[$code] ?? 0)];
        }

        return $areas;
    }

    /**
     * Programmes with at least one activity, furthest along first. Two can share a name;
     * the second is told apart by a number, as on screen.
     *
     * @param  array<string, mixed>  $m
     * @return list<array{name: string, reached: int, target: int, spent: int, budget: int, light: string}>
     */
    private function programmes(array $m): array
    {
        $seen = [];
        $programmes = [];

        foreach ((array) ($m['programme_performance'] ?? []) as $p) {
            if (($p['activities'] ?? []) === []) {
                continue;
            }
            $name = trim((string) ($p['name'] ?? '')) ?: 'Unnamed programme';
            $seen[$name] = ($seen[$name] ?? 0) + 1;
            $light = (string) ($p['traffic_light'] ?? 'unrated');

            $programmes[] = [
                'name' => $seen[$name] === 1 ? $name : "{$name} ({$seen[$name]})",
                'reached' => (int) ($p['reached'] ?? 0),
                'target' => (int) ($p['target'] ?? 0),
                'spent' => (int) ($p['budget']['spent'] ?? 0),
                'budget' => (int) ($p['budget']['allocated'] ?? 0),
                'light' => isset(self::STANDING[$light]) ? $light : 'unrated',
            ];
        }

        // Withheld counts sort as they are drawn, so the order gives nothing away either.
        $share = fn (array $p): float => $p['target'] > 0 ? $this->drawn($p['reached']) / $p['target'] : -1.0;
        usort($programmes, static fn (array $a, array $b): int => $share($b) <=> $share($a));

        return $programmes;
    }

    /* ------------------------------------------------------------------- the report */

    /**
     * @param  array<string, mixed>  $m
     * @param  array<string, array{name: string, supported: int}>  $areas
     * @return list<array{label: string, value: string, note?: string}>
     */
    private function highlights(array $m, array $areas): array
    {
        $supported = (int) ($m['population']['net_unique_served'] ?? 0);
        $registered = (int) ($m['population']['total_individuals'] ?? 0);
        $allocated = (int) ($m['benefits']['budget']['allocated'] ?? 0);
        $value = (int) ($m['benefits']['budget']['utilized_value'] ?? 0);

        return [
            ['label' => 'People supported', 'value' => $this->count($supported), 'note' => $this->shareOfPeople($supported, $registered).' of people registered'],
            ['label' => 'People registered', 'value' => $this->count($registered), 'note' => 'and '.$this->count($m['population']['total_households'] ?? 0).' households'],
            ['label' => 'Value delivered', 'value' => SvgChart::compactNaira($value), 'note' => $allocated > 0 ? $this->percent($value / $allocated).' of the '.SvgChart::compactNaira($allocated).' budget' : 'No budget set'],
            ['label' => 'Areas with support', 'value' => (string) count($this->reached($areas)), 'note' => 'of '.count($areas).' local government areas'],
        ];
    }

    /**
     * The same list, in the same order, as the Overview page.
     *
     * @param  array<string, mixed>  $m
     * @param  array<string, array{name: string, supported: int}>  $areas
     * @param  list<array{name: string, reached: int, target: int, spent: int, budget: int, light: string}>  $programmes
     */
    private function attention(array $m, array $areas, array $programmes, DashboardFilter $filter): ?ReportFigure
    {
        if ((int) ($m['population']['total_individuals'] ?? 0) === 0) {
            return null;
        }

        $items = [];
        $add = function (string $label, int $count, int $of = 0) use (&$items): void {
            if ($count > 0) {
                $items[] = $this->item($label, number_format($count).($of > 0 ? ' of '.number_format($of) : ''));
            }
        };

        $add('Local government areas that have had no support yet', count($areas) - count($this->reached($areas)), count($areas));
        $add('Programmes far behind target', count(array_filter($programmes, static fn (array $p): bool => $p['light'] === 'red')), count($programmes));
        // A chosen period empties the months outside it, which is not a break in support.
        if ($filter->year === null && $filter->quarter === null && $filter->month === null) {
            $add('Full months in a row without any support recorded', $this->quietMonths($this->points($m['trends']['disbursement'] ?? [])));
        }
        $add('Referrals between agencies that are overdue', (int) ($m['referrals']['overdue'] ?? 0), (int) ($m['referrals']['total'] ?? 0));
        $add('Complaints that took longer than allowed', (int) ($m['grievances']['sla_breaches'] ?? 0), (int) ($m['grievances']['total'] ?? 0));

        return $items === [] ? null : new ReportFigure('Needs attention', items: array_slice($items, 0, self::ATTENTION_LIMIT), wide: true);
    }

    /**
     * @param  array{rows: list<array<string, mixed>>, boundaries: list<array{code: string, name: string, geometry: mixed}>}  $map
     * @param  array<string, array{name: string, supported: int}>  $areas
     */
    private function map(array $map, array $areas): ?ReportFigure
    {
        if ($map['boundaries'] === []) {
            return null;
        }

        // Classes of roughly equal size, so the map separates areas however counts are spread.
        $values = array_map(fn (array $area): int => $this->drawn($area['supported']), array_values($this->reached($areas)));
        sort($values);
        $starts = [];
        foreach (array_keys(self::SHADES) as $i) {
            if ($values !== []) {
                $starts[] = $values[intdiv($i * count($values), count(self::SHADES))];
            }
        }
        $starts = array_values(array_unique($starts));
        $shades = array_slice(self::SHADES, count(self::SHADES) - count($starts));

        $counts = array_fill(0, count($starts), 0);
        $shapes = [];
        foreach ($map['boundaries'] as $boundary) {
            $supported = $this->drawn($areas[$boundary['code']]['supported'] ?? 0);
            $class = null;
            foreach ($starts as $i => $from) {
                $class = $supported >= $from ? $i : $class;
            }
            if ($class !== null) {
                $counts[$class]++;
            }
            $geometry = is_string($boundary['geometry']) ? (array) json_decode($boundary['geometry'], true) : (array) $boundary['geometry'];
            $shapes[] = ['geometry' => $geometry, 'color' => $class === null ? self::NO_SUPPORT : $shades[$class]];
        }

        $items = [];
        foreach (array_reverse($starts, true) as $i => $from) {
            $to = ($starts[$i + 1] ?? null) === null ? null : $starts[$i + 1] - 1;
            $range = match ($to) {
                null => number_format($from).' or more',
                $from => number_format($from),
                default => number_format($from).'–'.number_format($to),
            };
            $items[] = ['label' => "{$range} people", 'value' => $this->areaCount($counts[$i]), 'color' => $shades[$i]];
        }
        $items[] = ['label' => 'No support yet', 'value' => $this->areaCount(count($areas) - count($values)), 'color' => self::NO_SUPPORT];

        return $this->figure('Where support has reached', 'People supported in each local government area', SvgChart::map($shapes, self::HALF, 232), $items, 'No boundary shapes to draw.');
    }

    /** @param  array<string, array{name: string, supported: int}>  $areas */
    private function largestAreas(array $areas): ReportFigure
    {
        $rows = array_map(static fn (array $a): array => ['label' => $a['name'], 'count' => $a['supported']], array_values($this->reached($areas)));
        usort($rows, fn (array $a, array $b): int => $this->drawn($b['count']) <=> $this->drawn($a['count']));
        $rest = count($rows) - self::ROW_LIMIT;

        return $this->figure(
            'People supported by area',
            $rest > 0 ? 'The '.self::ROW_LIMIT.' areas with the most' : 'Every area with support',
            SvgChart::bars(array_slice($rows, 0, self::ROW_LIMIT), self::HALF, $this->minimum),
            [],
            'No support recorded in this view yet.',
            $rest > 0 ? "And {$rest} more ".Str::plural('area', $rest).'.' : null,
        );
    }

    /** @param  array<string, mixed>  $m */
    private function valueSoFar(array $m): ReportFigure
    {
        $months = $this->points($m['trends']['disbursement'] ?? []);
        $values = array_column($months, 'value');
        $money = static fn (float $kobo): string => SvgChart::compactNaira($kobo);

        // What came before the first month shown is already delivered when the line starts.
        $running = (float) ($m['benefits']['budget']['utilized_value'] ?? 0) - array_sum($values);
        $points = [];
        foreach ($months as $month) {
            $running += $month['value'];
            $points[] = ['month' => $month['month'], 'value' => $running];
        }
        $best = $values === [] ? null : $months[(int) array_search(max($values), $values, true)];

        return $this->figure(
            'Value delivered so far',
            'Running total at the end of each month',
            SvgChart::area($points, self::HALF, 150, $money, $money),
            $best === null ? [] : [$this->item('Most in one month, '.$this->monthLong($best['month']), $money($best['value']))],
            'No support delivered in this period.',
        );
    }

    /** @param  array<string, mixed>  $m */
    private function types(array $m): ReportFigure
    {
        $types = array_values(array_filter((array) ($m['benefits']['by_type'] ?? []), static fn (array $t): bool => ($t['benefit_count'] ?? 0) > 0));
        usort($types, static fn (array $a, array $b): int => $b['benefit_count'] <=> $a['benefit_count']);

        $rows = array_map(static fn (array $type): array => [
            'label' => ($type['key'] ?? '') !== '' ? Str::headline((string) $type['key']) : 'Not set',
            'count' => (int) $type['benefit_count'],
            'text' => number_format((int) $type['benefit_count']).' · '.SvgChart::compactNaira((float) ($type['total_value'] ?? 0)),
        ], $types);

        return $this->figure('What was delivered', 'Number of deliveries, and their value', SvgChart::bars($rows, self::HALF), [], 'No support delivered in this view yet.');
    }

    /** @param  list<array{name: string, reached: int, target: int, spent: int, budget: int, light: string}>  $programmes */
    private function progress(array $programmes): ?ReportFigure
    {
        $planned = array_values(array_filter($programmes, static fn (array $p): bool => $p['target'] > 0));
        if ($planned === []) {
            return null;
        }

        $shown = array_slice($planned, 0, self::ROW_LIMIT);
        $chart = SvgChart::bars(array_map(fn (array $p): array => [
            'label' => $p['name'],
            'count' => (int) round($this->drawn($p['reached']) / $p['target'] * 100),
            'color' => self::STANDING[$p['light']][1],
            'text' => $this->shareOfPeople($p['reached'], $p['target']),
        ], $shown), self::FULL, whole: 100);

        $items = [];
        foreach (['green', 'yellow', 'red'] as $light) {
            $count = count(array_filter($planned, static fn (array $p): bool => $p['light'] === $light));
            $items[] = ['label' => self::STANDING[$light][0], 'value' => $count.' '.Str::plural('programme', $count), 'color' => self::STANDING[$light][1]];
        }

        return $this->figure(
            'Programmes against target',
            'People reached as a share of the people planned',
            $chart,
            $items,
            'No programme has reached 1% of its target yet.',
            count($planned) > count($shown) ? 'The '.count($shown).' furthest along, of '.count($planned).'. All are in the table at the end.' : null,
            wide: true,
        );
    }

    /** @param  array<string, mixed>  $m */
    private function people(array $m): ReportFigure
    {
        $missing = (int) ($m['demographics']['age_bands']['unknown'] ?? 0);
        $bands = array_map(fn (array $band): array => [
            'band' => (string) $band['band'],
            'female' => $this->drawn((int) $band['female']),
            'male' => $this->drawn((int) $band['male']),
        ], array_values((array) ($m['demographics']['gender_by_age'] ?? [])));

        return $this->figure(
            'Who is registered',
            'Women and men by age, as a share of everyone shown',
            SvgChart::pyramid($bands, self::FULL, $this->minimum),
            [],
            'No ages recorded in this view yet.',
            $missing > 0 ? 'Age is missing for '.$this->count($missing).' people, who are not shown.' : null,
            wide: true,
        );
    }

    /** @param  array<string, mixed>  $m */
    private function agencies(array $m): ?ReportFigure
    {
        $rows = [];
        foreach ((array) ($m['mda_delivery'] ?? []) as $agency) {
            if (($agency['reached'] ?? 0) > 0) {
                $rows[] = ['label' => (string) ($agency['mda'] ?? 'Unnamed agency'), 'count' => (int) $agency['reached']];
            }
        }
        if ($rows === []) {
            return null;
        }
        usort($rows, fn (array $a, array $b): int => $this->drawn($b['count']) <=> $this->drawn($a['count']));

        return $this->figure(
            'People supported by agency',
            count($rows) > self::ROW_LIMIT ? 'The '.self::ROW_LIMIT.' agencies with the most, of '.count($rows) : 'Every agency that has given support',
            SvgChart::bars(array_slice($rows, 0, self::ROW_LIMIT), self::FULL, $this->minimum),
            [],
            null,
            'A person supported by two agencies is counted by each.',
            wide: true,
        );
    }

    /** @param  array<string, mixed>  $m */
    private function together(array $m): ?ReportFigure
    {
        $c = $m['coordination'] ?? null;
        if (! is_array($c)) {
            return null;
        }
        $of = static fn (mixed $part, mixed $whole): string => number_format((int) $part).' of '.number_format((int) $whole);

        return new ReportFigure('Agencies working together', items: [
            $this->item('Programmes run by more than one', number_format((int) ($c['joint_programmes'] ?? 0))),
            $this->item('People supported by more than one', $this->count($c['cross_mda_beneficiaries'] ?? 0)),
            $this->item('Referrals completed', $of($m['referrals']['completed'] ?? 0, $m['referrals']['total'] ?? 0)),
            $this->item('Requests to serve accepted', $of($c['request_to_serve']['accepted'] ?? 0, $c['request_to_serve']['raised'] ?? 0)),
        ]);
    }

    /** @param  array<string, mixed>  $m */
    private function records(array $m): ?ReportFigure
    {
        $quality = (array) ($m['registry_quality'] ?? []);
        if ((int) ($quality['total'] ?? 0) === 0) {
            return null;
        }

        return new ReportFigure('How complete the records are', items: [
            $this->item('NIN recorded', $this->percent($quality['nin_completeness'] ?? null)),
            $this->item('Phone number recorded', $this->percent($quality['phone_completeness'] ?? null)),
            $this->item('All fields, on average', $this->percent($quality['data_completeness'] ?? null)),
            $this->item('Possible duplicates found', number_format((int) ($quality['duplicates_detected'] ?? 0))),
        ]);
    }

    /* --------------------------------------------------------------------- wording */

    /**
     * @param  array<string, array{name: string, supported: int}>  $areas
     * @return array<string, array{name: string, supported: int}>
     */
    private function reached(array $areas): array
    {
        return array_filter($areas, static fn (array $area): bool => $area['supported'] > 0);
    }

    private function areaCount(int $count): string
    {
        return $count.' '.Str::plural('area', $count);
    }

    /** What a mark is drawn from: a withheld count is drawn as the smallest one possible. */
    private function drawn(int $count): int
    {
        return $this->held($count) ? 1 : $count;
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

    /**
     * Whole months since the last delivery, leaving out the month under way.
     *
     * @param  list<array{month: string, value: float}>  $months
     */
    private function quietMonths(array $months): int
    {
        $delivered = array_keys(array_filter($months, static fn (array $month): bool => $month['value'] > 0));

        return $delivered === [] ? 0 : max(0, count($months) - 2 - (int) end($delivered));
    }
}
