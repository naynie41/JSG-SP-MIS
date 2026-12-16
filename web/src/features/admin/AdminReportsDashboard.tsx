import { useState } from 'react'
import { ChartColumn, Download } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import {
  BlankPanel,
  LoadError,
  Loading,
  PageActions,
  Panel,
  Stats,
} from '@/components/Console'
import { useToast } from '@/components/Toast/ToastProvider'
import { dashboardApi } from '@/features/dashboard/api'
import { useDashboard } from '@/features/dashboard/hooks'
import { EMPTY_FILTER } from '@/features/dashboard/types'
import type { DashboardFilterValue, DashboardResponse } from '@/features/dashboard/types'
import { compactNaira } from '@/features/reports/charts/geometry'
import { countText } from '@/features/reports/counts'
import { shareOf } from '@/features/console/charts'
import { AgePanel, GenderSplit, GrowthPanel, LgaPanel, MonthlyPanel, ValuePanel } from '@/features/console/figures'
import { BenefitTypesPanel, BudgetPanel, DashboardFilters, programmeSpend, ReachPanel, StatusPanel } from '@/features/console/reports'
import { GRIEVANCE_STATUS_LABELS } from '@/features/grievances/constants'
import { REFERRAL_STATUS_LABELS } from '@/features/referrals/constants'
import styles from '@/features/console/console.module.css'

const count = (value: number) => value.toLocaleString()

function Charts({ data }: { data: DashboardResponse }) {
  const { metrics } = data
  const minimum = data.min_cell_size ?? null

  return (
    <div className={styles.grid}>
      <div className={styles.stack}>
        <GrowthPanel points={metrics.trends?.beneficiaries_cumulative} />
        <MonthlyPanel
          title="New registrations"
          unit="people"
          points={metrics.trends?.registrations}
          format={(value) => countText(value, minimum)}
        />
        <LgaPanel metrics={metrics} minimum={minimum} />
        <BudgetPanel title="Budget used by programme" rows={programmeSpend(metrics)} />
        <BudgetPanel
          title="Budget used by MDA"
          rows={(metrics.mda_delivery ?? []).map((row) => ({
            name: row.mda ?? 'Unnamed MDA',
            used: row.delivered_value,
            budget: row.allocated,
          }))}
        />
      </div>
      <div className={styles.stack}>
        <Panel title="Women and men">
          <GenderSplit metrics={metrics} minimum={minimum} />
        </Panel>
        <AgePanel metrics={metrics} minimum={minimum} />
        <ValuePanel points={metrics.trends?.disbursement} />
        <BenefitTypesPanel metrics={metrics} />
        <ReachPanel metrics={metrics} minimum={minimum} />
        <StatusPanel
          title="Referrals by status"
          unit="referrals"
          byStatus={metrics.referrals?.by_status ?? {}}
          labels={REFERRAL_STATUS_LABELS}
        />
        <StatusPanel
          title="Grievances by status"
          unit="grievances"
          byStatus={metrics.grievances?.by_status ?? {}}
          labels={GRIEVANCE_STATUS_LABELS}
        />
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------- page */

/** The state's figures in one place, narrowed by period, MDA, programme or LGA (FR-DSH-01). */
export function AdminReportsDashboard({ canExport }: { canExport: boolean }) {
  const toast = useToast()
  const [filter, setFilter] = useState<DashboardFilterValue>(EMPTY_FILTER)
  const [exporting, setExporting] = useState(false)
  const active = Object.values(filter).some((value) => value !== null)
  const { data, isLoading, isFetching, isPlaceholderData, refetch } = useDashboard(active ? filter : undefined)

  async function runExport() {
    setExporting(true)
    try {
      // 'board' asks for this page's figures, not the executive suite's sectioned export.
      await dashboardApi.export('pdf', active ? filter : undefined, 'state-dashboard.pdf', 'board')
    } catch {
      toast.error('Could not export the dashboard', 'Please try again.')
    } finally {
      setExporting(false)
    }
  }

  if (isLoading) return <Loading label="Loading dashboard" />
  if (!data) return <LoadError what="the dashboard" onRetry={() => void refetch()} />

  const { metrics } = data
  const minimum = data.min_cell_size ?? null
  const { budget, disbursed } = metrics.benefits
  const total = metrics.registry.beneficiaries.total

  if (total === 0 && !active) return <BlankPanel icon={ChartColumn} title="No figures yet" />

  return (
    <>
      <PageActions>
        {canExport && (
          <Button variant="tertiary" leftIcon={Download} loading={exporting} onClick={() => void runExport()}>
            Export PDF
          </Button>
        )}
      </PageActions>

      <DashboardFilters
        show={['year', 'quarter', 'mda_id', 'programme_id', 'lga']}
        data={data}
        filter={filter}
        onChange={setFilter}
      />

      {/* A filter change keeps the last picture on screen, dimmed, until the new one lands. */}
      <div className={isPlaceholderData ? styles.updating : undefined} aria-busy={isPlaceholderData && isFetching}>
        <Stats
          label="Headline figures"
          items={[
            { label: 'Beneficiaries', value: countText(total, minimum) },
            { label: 'People served', value: countText(metrics.population?.net_unique_served ?? 0, minimum) },
            { label: 'Benefits delivered', value: count(disbursed.benefit_count) },
            { label: 'Value delivered', value: compactNaira(disbursed.total_value) },
            {
              label: 'Budget used',
              value: shareOf(budget.utilized_value, budget.allocated),
              note: `of ${compactNaira(budget.allocated)}`,
            },
          ]}
        />
        <Charts data={data} />
      </div>
    </>
  )
}
