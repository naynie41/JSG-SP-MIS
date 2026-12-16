<?php

declare(strict_types=1);

namespace App\Domain\Reporting\Export;

use Illuminate\Support\Carbon;

/**
 * Turns the executive dashboard metric bundle into an AGGREGATE {@see ReportData} for
 * CSV/Excel/PDF export (PRD FR-RPT-03). Every row is a section/metric/value tuple built
 * from de-identified aggregates — there is NO beneficiary-level data and NO PII column,
 * so an executive export can never leak identities (SECURITY.md). The same builder feeds
 * both row formats, so they always agree. A count of people under `min_cell_size` is
 * written "Under 5", as it is on screen and in the PDF.
 */
class ExecutiveExportBuilder
{
    use WritesReportFigures;

    /**
     * @param  array<string, mixed>  $dashboard  what DashboardService answers with (scoped + filtered)
     */
    public function build(array $dashboard, string $scopeLabel, string $subtitle = 'Counts only · no personal records'): ReportData
    {
        $m = $dashboard['metrics'];
        $this->minimum = isset($dashboard['min_cell_size']) ? (int) $dashboard['min_cell_size'] : null;

        $rows = [];
        $add = function (string $section, string $metric, string $value) use (&$rows): void {
            $rows[] = ['section' => $section, 'metric' => $metric, 'value' => $value];
        };

        $naira = $this->naira(...);
        $count = fn ($n): string => number_format((int) $n);
        $people = $this->count(...);
        $pct = $this->percent(...);

        $pop = $m['population'] ?? [];
        $add('People', 'Total beneficiaries', $people($pop['net_unique_served'] ?? 0));
        $add('People', 'Total households', $people($pop['total_households'] ?? 0));
        $add('People', 'Total individuals', $people($pop['total_individuals'] ?? 0));
        $add('People', 'New registrations in the period', $people($pop['new_registrations_period'] ?? 0));
        $add('Coverage', 'LGAs covered', $count($pop['lgas_covered'] ?? 0));
        $add('Coverage', 'Wards covered', $count($pop['wards_covered'] ?? 0));

        $b = $m['benefits']['budget'] ?? [];
        $add('Budget', 'Allocated', $naira($b['allocated'] ?? 0));
        $add('Budget', 'Value delivered', $naira($b['utilized_value'] ?? 0));
        $add('Budget', 'Remaining', $naira($b['remaining'] ?? 0));
        $add('Budget', 'Budget delivered', $pct($b['utilization_rate'] ?? null));

        $prog = $m['programmes'] ?? [];
        $add('Programmes', 'Active programmes', $count($prog['active'] ?? 0));
        $add('Programmes', 'Active activities', $count($prog['activities_active'] ?? 0));
        foreach ($m['programme_performance'] ?? [] as $p) {
            $name = $p['name'] ?? 'Programme';
            $add('Programme performance', "{$name} — reached / target", $people($p['reached'] ?? 0).' / '.$count($p['target'] ?? 0).' ('.(($p['target'] ?? 0) > 0 ? $this->shareOfPeople((int) ($p['reached'] ?? 0), (int) $p['target']) : '—').')');
            $add('Programme performance', "{$name} — delivered / allocated", $naira($p['budget']['spent'] ?? 0).' / '.$naira($p['budget']['allocated'] ?? 0));
        }

        $d = $m['demographics'] ?? [];
        $ab = $d['age_bands'] ?? [];
        $add('Demographics', 'Female share', ($d['gender_known'] ?? 0) > 0 ? $this->shareOfPeople((int) ($d['by_gender']['female'] ?? 0), (int) $d['gender_known']) : '—');
        $add('Demographics', 'Children (0–17)', $people($ab['children'] ?? 0));
        $add('Demographics', 'Youth (18–34)', $people($ab['youth'] ?? 0));
        $add('Demographics', 'Adults (35–59)', $people($ab['adults'] ?? 0));
        $add('Demographics', 'Elderly (60+)', $people($ab['elderly'] ?? 0));

        $cb = $m['coverage_bands']['summary'] ?? [];
        $add('Coverage by LGA', 'LGAs with high coverage', $count($cb['green'] ?? 0));
        $add('Coverage by LGA', 'LGAs with moderate coverage', $count($cb['yellow'] ?? 0));
        $add('Coverage by LGA', 'LGAs with low coverage', $count($cb['red'] ?? 0));

        $rq = $m['registry_quality'] ?? [];
        $add('Record quality', 'Verified', $people($rq['verified'] ?? 0));
        $add('Record quality', 'Awaiting review', $people($rq['pending'] ?? 0));
        $add('Record quality', 'Possible duplicates found', $people($rq['duplicates_detected'] ?? 0));
        $add('Record quality', 'NIN recorded', $pct($rq['nin_completeness'] ?? null));
        $add('Record quality', 'All details recorded', $pct($rq['data_completeness'] ?? null));

        $c = $m['coordination'] ?? null;
        if (is_array($c)) {
            $add('Coordination', 'Active agencies', $count($c['active_mdas'] ?? 0));
            $add('Coordination', 'Joint programmes', $count($c['joint_programmes'] ?? 0));
            $add('Coordination', 'Cross-MDA beneficiaries', $people($c['cross_mda_beneficiaries'] ?? 0));
            $add('Coordination', 'Referral completion', $pct($c['referral_throughput']['completion_rate'] ?? null));
            $add('Coordination', 'Request-to-serve approval', $pct($c['request_to_serve']['approval_rate'] ?? null));
        }

        return new ReportData(
            reportKey: 'executive-dashboard',
            title: 'Executive dashboard',
            subtitle: $subtitle,
            scopeLabel: $scopeLabel,
            generatedAt: Carbon::now(),
            columns: [
                new ReportColumn('section', 'Section'),
                new ReportColumn('metric', 'Metric'),
                new ReportColumn('value', 'Value'),
            ],
            rows: $rows,
        );
    }
}
