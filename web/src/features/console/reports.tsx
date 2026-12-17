import { CalendarClock, Download } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, consoleStyles, FilterSelect, ListTable, LoadError, Muted, TwoLine } from '@/components/Console'
import type { FilterOption } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import type { DashboardFilterValue, DashboardMetrics, DashboardResponse } from '@/features/dashboard/types'
import { titleCase } from '@/features/registry/constants'
import { compactNaira } from '@/features/reports/charts/geometry'
import { countText, drawnCount, isHeld } from '@/features/reports/counts'
import { useDownloadRun, useReportRuns, useReportSchedules, useUpdateSchedule } from '@/features/reports/hooks'
import type { ReportRun, ReportSchedule } from '@/features/reports/types'
import { formatDateTime, formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { BarPanel, ChartPanel, COLOR, shareOf, Stacked } from './charts'
import styles from './console.module.css'

/* The parts every console's Reports page is made of. */

/** Longest list a chart draws. */
const MOST = 10

/* ------------------------------------------------------------------- filters */

export type FilterKey = 'year' | 'quarter' | 'mda_id' | 'programme_id' | 'lga'

export function DashboardFilters({
  show,
  data,
  filter,
  onChange,
}: {
  show: FilterKey[]
  data: DashboardResponse
  filter: DashboardFilterValue
  onChange: (filter: DashboardFilterValue) => void
}) {
  const options = data.filter_options
  const named = (items: { id: string; name: string }[] = []) => items.map(({ id, name }) => ({ value: id, label: name }))
  const controls: Record<FilterKey, { label: string; options: FilterOption[] }> = {
    year: { label: 'All years', options: (options?.years ?? []).map((y) => ({ value: String(y), label: String(y) })) },
    quarter: { label: 'All quarters', options: [1, 2, 3, 4].map((q) => ({ value: String(q), label: `Q${q}` })) },
    mda_id: { label: 'All MDAs', options: named(options?.mdas) },
    programme_id: { label: 'All programmes', options: named(options?.programmes) },
    lga: { label: 'All LGAs', options: (options?.lgas ?? []).map((lga) => ({ value: lga, label: titleCase(lga) })) },
  }

  function set(key: FilterKey, raw: string) {
    const value = raw === '' ? null : key === 'year' || key === 'quarter' ? Number(raw) : raw
    onChange({ ...filter, [key]: value })
  }

  return (
    <div className={consoleStyles.filters} role="group" aria-label="Dashboard filters">
      {show.map((key) => (
        <FilterSelect
          key={key}
          narrow
          label={controls[key].label}
          options={controls[key].options}
          value={String(filter[key] ?? '')}
          onChange={(value) => set(key, value)}
        />
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------- charts */

export interface Spend {
  name: string
  used: number
  budget: number
}

/** How much of each budget has reached people. Full rows, so shares compare. */
export function BudgetPanel({ title, rows }: { title: string; rows: Spend[] }) {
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

export const programmeSpend = (metrics: DashboardMetrics): Spend[] =>
  (metrics.programme_performance ?? []).map((programme) => ({
    name: programme.name ?? 'Unnamed programme',
    used: programme.budget.spent,
    budget: programme.budget.allocated,
  }))

export function ReachPanel({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  const reach = (metrics.programme_performance ?? [])
    .filter((programme) => programme.target > 0)
    .sort((a, b) => b.reached - a.reached)
    .slice(0, MOST)

  return (
    <ChartPanel
      title="People reached against target"
      table={{
        columns: ['Programme', 'Reached', 'Target'],
        rows: reach.map((programme) => [
          programme.name ?? 'Unnamed programme',
          countText(programme.reached, minimum),
          programme.target.toLocaleString(),
        ]),
      }}
    >
      <Stacked
        whole
        format={(value) => countText(value, minimum)}
        rows={reach.map((programme) => ({
          label: programme.name ?? 'Unnamed programme',
          parts: [
            drawnCount(programme.reached, minimum),
            Math.max(0, programme.target - drawnCount(programme.reached, minimum)),
          ],
          end: isHeld(programme.reached, minimum)
            ? countText(programme.reached, minimum)
            : shareOf(programme.reached, programme.target),
        }))}
        series={[
          { label: 'Reached', color: COLOR.main },
          { label: 'Still to reach', color: COLOR.rest },
        ]}
      />
    </ChartPanel>
  )
}

export function BenefitTypesPanel({ metrics }: { metrics: DashboardMetrics }) {
  return (
    <BarPanel
      title="Benefits by type"
      unit="benefits"
      rows={[...metrics.benefits.by_type]
        .sort((a, b) => b.benefit_count - a.benefit_count)
        .map((type) => ({ label: type.key ? sentence(type.key) : 'Not set', value: type.benefit_count }))}
    />
  )
}

export function StatusPanel({
  title,
  unit,
  byStatus,
  labels,
}: {
  title: string
  unit: string
  byStatus: Record<string, number>
  labels: Record<string, string>
}) {
  return (
    <BarPanel
      title={title}
      unit={unit}
      rows={Object.entries(byStatus)
        .filter(([, value]) => value > 0)
        .map(([status, value]) => ({ label: labels[status] ?? sentence(status), value }))}
    />
  )
}

/* ------------------------------------------------------------------- exports */

const FORMATS: Record<string, string> = { csv: 'CSV', xlsx: 'Excel', pdf: 'PDF' }
const formatName = (format: string) => FORMATS[format] ?? format.toUpperCase()

function Schedules({ canManage }: { canManage: boolean }) {
  const { data, isLoading, refetch } = useReportSchedules()
  const update = useUpdateSchedule()

  if (!isLoading && !data) return <LoadError what="scheduled reports" onRetry={() => void refetch()} />

  const columns: Column<ReportSchedule>[] = [
    { key: 'name', header: 'Report', render: (schedule) => <strong>{schedule.name}</strong> },
    { key: 'frequency', header: 'How often', render: (schedule) => sentence(schedule.frequency) },
    { key: 'format', header: 'Format', render: (schedule) => formatName(schedule.format) },
    {
      key: 'recipients',
      header: 'People',
      align: 'right',
      render: (schedule) => (schedule.recipient_user_ids ?? []).length.toLocaleString(),
    },
    {
      key: 'last',
      header: 'Last sent',
      render: (schedule) => (schedule.last_run_on ? formatDay(schedule.last_run_on) : <Muted>Never</Muted>),
    },
    {
      key: 'status',
      header: 'Status',
      render: (schedule) => <Badge variant={statusVariant(schedule.status)}>{sentence(schedule.status)}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (schedule) =>
        canManage && (
          <Button
            size="sm"
            variant="tertiary"
            disabled={update.isPending}
            aria-label={`${schedule.status === 'active' ? 'Pause' : 'Resume'} ${schedule.name}`}
            onClick={() =>
              update.mutate({
                id: schedule.id,
                changes: { status: schedule.status === 'active' ? 'paused' : 'active' },
              })
            }
          >
            {schedule.status === 'active' ? 'Pause' : 'Resume'}
          </Button>
        ),
    },
  ]

  return (
    <ListTable
      caption="Scheduled reports"
      columns={columns}
      rows={data ?? []}
      getRowId={(schedule) => schedule.id}
      loading={isLoading}
      empty={<Blank icon={CalendarClock} title="No scheduled reports" />}
    />
  )
}

function Runs() {
  const { data, isLoading, refetch } = useReportRuns()
  const download = useDownloadRun()

  if (!isLoading && !data) return <LoadError what="exports" onRetry={() => void refetch()} />

  const columns: Column<ReportRun>[] = [
    { key: 'report', header: 'Report', render: (run) => <strong>{run.report_label ?? run.report_key ?? 'Report'}</strong> },
    { key: 'requested', header: 'Requested', render: (run) => formatDateTime(run.created_at) },
    { key: 'rows', header: 'Rows', align: 'right', render: (run) => (run.row_count ?? 0).toLocaleString() },
    {
      key: 'status',
      header: 'Status',
      render: (run) => (
        <>
          <Badge variant={statusVariant(`batch.${run.status}`)}>
            {run.download_ready ? 'Ready' : sentence(run.status)}
          </Badge>
          {run.error && <TwoLine main={null} sub={run.error} />}
        </>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (run) =>
        run.download_ready && (
          <Button
            size="sm"
            variant="tertiary"
            leftIcon={Download}
            disabled={download.isPending}
            aria-label={`Download ${run.report_label ?? 'report'} as ${formatName(run.format)}`}
            onClick={() => download.mutate(run)}
          >
            {formatName(run.format)}
          </Button>
        ),
    },
  ]

  return (
    <ListTable
      caption="Recent exports"
      columns={columns}
      rows={data?.items ?? []}
      getRowId={(run) => run.id}
      loading={isLoading}
      empty={<Blank icon={Download} title="No exports yet" />}
    />
  )
}

/** The Exports tab: what is sent on a schedule, and the files already made. */
export function ReportHistory({ canManage }: { canManage: boolean }) {
  return (
    <>
      <h2 className={styles.sectionTitle}>Scheduled</h2>
      <Schedules canManage={canManage} />
      <h2 className={styles.sectionTitle}>Recent</h2>
      <Runs />
    </>
  )
}
