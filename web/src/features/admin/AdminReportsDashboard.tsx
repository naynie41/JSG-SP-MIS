import { useState } from 'react'
import { ChartColumn, Download } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import {
  BlankPanel,
  consoleStyles,
  FilterSelect,
  LoadError,
  Loading,
  PageActions,
  Panel,
  Stats,
} from '@/components/Console'
import type { FilterOption } from '@/components/Console'
import { useToast } from '@/components/Toast/ToastProvider'
import { dashboardApi } from '@/features/dashboard/api'
import { useDashboard } from '@/features/dashboard/hooks'
import { EMPTY_FILTER } from '@/features/dashboard/types'
import type { DashboardFilterValue, DashboardResponse } from '@/features/dashboard/types'
import { titleCase } from '@/features/registry/constants'
import { compactNaira } from '@/features/reports/charts/geometry'
import { countText } from '@/features/reports/counts'
import { sentence } from '@/lib/utils/text'
import { BarPanel, ChartPanel, COLOR, shareOf, Stacked } from './charts'
import { AgePanel, GenderSplit, GrowthPanel, LgaPanel, MonthlyPanel, ValuePanel } from './figures'
import styles from './console.module.css'

const count = (value: number) => value.toLocaleString()

/** Longest list a chart draws. */
const MOST = 10

/* ------------------------------------------------------------------- filters */

type FilterKey = 'year' | 'quarter' | 'mda_id' | 'programme_id' | 'lga'

function Filters({
  data,
  filter,
  onChange,
}: {
  data: DashboardResponse
  filter: DashboardFilterValue
  onChange: (filter: DashboardFilterValue) => void
}) {
  const options = data.filter_options
  const named = (items: { id: string; name: string }[] = []) => items.map(({ id, name }) => ({ value: id, label: name }))
  const controls: { key: FilterKey; label: string; options: FilterOption[] }[] = [
    { key: 'year', label: 'All years', options: (options?.years ?? []).map((y) => ({ value: String(y), label: String(y) })) },
    { key: 'quarter', label: 'All quarters', options: [1, 2, 3, 4].map((q) => ({ value: String(q), label: `Q${q}` })) },
    { key: 'mda_id', label: 'All MDAs', options: named(options?.mdas) },
    { key: 'programme_id', label: 'All programmes', options: named(options?.programmes) },
    { key: 'lga', label: 'All LGAs', options: (options?.lgas ?? []).map((lga) => ({ value: lga, label: titleCase(lga) })) },
  ]

  function set(key: FilterKey, raw: string) {
    const value = raw === '' ? null : key === 'year' || key === 'quarter' ? Number(raw) : raw
    onChange({ ...filter, [key]: value })
  }

  return (
    <div className={consoleStyles.filters} role="group" aria-label="Dashboard filters">
      {controls.map((control) => (
        <FilterSelect
          key={control.key}
          narrow
          label={control.label}
          options={control.options}
          value={String(filter[control.key] ?? '')}
          onChange={(value) => set(control.key, value)}
        />
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------- charts */

interface Spend {
  name: string
  used: number
  budget: number
}

/** How much of each budget has reached people. Full rows, so shares compare. */
function BudgetPanel({ title, rows }: { title: string; rows: Spend[] }) {
  const shown = rows
    .filter((row) => row.budget > 0)
    .sort((a, b) => b.budget - a.budget)
    .slice(0, MOST)

  return (
    <ChartPanel
      title={title}
      table={{
        columns: ['Name', 'Delivered', 'Budget', 'Used'],
        rows: shown.map((row) => [row.name, compactNaira(row.used), compactNaira(row.budget), shareOf(row.used, row.budget)]),
      }}
    >
      <Stacked
        whole
        format={compactNaira}
        rows={shown.map((row) => ({
          label: row.name,
          parts: [row.used, Math.max(0, row.budget - row.used)],
          end: shareOf(row.used, row.budget),
        }))}
        series={[
          { label: 'Delivered', color: COLOR.main },
          { label: 'Left', color: COLOR.rest },
        ]}
      />
    </ChartPanel>
  )
}

function StatusPanel({ title, unit, byStatus }: { title: string; unit: string; byStatus: Record<string, number> }) {
  return (
    <BarPanel
      title={title}
      unit={unit}
      rows={Object.entries(byStatus)
        .filter(([, value]) => value > 0)
        .map(([status, value]) => ({ label: sentence(status), value }))}
    />
  )
}

function Charts({ data }: { data: DashboardResponse }) {
  const { metrics } = data
  const minimum = data.min_cell_size ?? null
  const programmes = metrics.programme_performance ?? []
  const reach = programmes
    .filter((programme) => programme.target > 0)
    .sort((a, b) => b.reached - a.reached)
    .slice(0, MOST)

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
        <BudgetPanel
          title="Budget used by programme"
          rows={programmes.map((programme) => ({
            name: programme.name ?? 'Unnamed programme',
            used: programme.budget.spent,
            budget: programme.budget.allocated,
          }))}
        />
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
        <BarPanel
          title="Benefits by type"
          unit="benefits"
          rows={[...metrics.benefits.by_type]
            .sort((a, b) => b.benefit_count - a.benefit_count)
            .map((type) => ({ label: type.key ? sentence(type.key) : 'Not set', value: type.benefit_count }))}
        />
        <ChartPanel
          title="People reached against target"
          table={{
            columns: ['Programme', 'Reached', 'Target'],
            rows: reach.map((programme) => [
              programme.name ?? 'Unnamed programme',
              countText(programme.reached, minimum),
              count(programme.target),
            ]),
          }}
        >
          <Stacked
            whole
            format={(value) => countText(value, minimum)}
            rows={reach.map((programme) => ({
              label: programme.name ?? 'Unnamed programme',
              parts: [programme.reached, Math.max(0, programme.target - programme.reached)],
              end: shareOf(programme.reached, programme.target),
            }))}
            series={[
              { label: 'Reached', color: COLOR.main },
              { label: 'Still to reach', color: COLOR.rest },
            ]}
          />
        </ChartPanel>
        <StatusPanel title="Referrals by status" unit="referrals" byStatus={metrics.referrals?.by_status ?? {}} />
        <StatusPanel title="Grievances by status" unit="grievances" byStatus={metrics.grievances?.by_status ?? {}} />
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

      <Filters data={data} filter={filter} onChange={setFilter} />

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
