import { CalendarClock, Download } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Loading, Muted, Page, Panel, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { ReportBuilderPanel } from '@/features/reports/ReportBuilderPanel'
import {
  useDownloadRun,
  useReportDatasets,
  useReportRuns,
  useReportSchedules,
  useUpdateSchedule,
} from '@/features/reports/hooks'
import type { ReportRun, ReportSchedule } from '@/features/reports/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime, formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { AdminReportsDashboard } from './AdminReportsDashboard'
import styles from './console.module.css'

const FORMATS: Record<string, string> = { csv: 'CSV', xlsx: 'Excel', pdf: 'PDF' }
const formatName = (format: string) => FORMATS[format] ?? format.toUpperCase()

/**
 * The shared report builder over the administrative datasets. Entitlement is not decided
 * here: the server releases those datasets only to a governance scope.
 */
function BuildPanel({ canExport }: { canExport: boolean }) {
  const { data, isLoading, refetch } = useReportDatasets()

  if (isLoading) return <Loading label="Loading report subjects" />
  if (!data) return <LoadError what="report subjects" onRetry={() => void refetch()} />

  return (
    <Panel title="New report">
      <ReportBuilderPanel plain datasets={data.filter((dataset) => dataset.admin)} canExport={canExport} />
    </Panel>
  )
}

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

/** State figures, a report builder, and the files it has produced. */
export function AdminReportsPage() {
  const { hasPermission } = useAuth()
  const canExport = hasPermission('reporting.export')

  return (
    <Page
      label="Reports"
      tabs={[
        { id: 'dashboard', label: 'Dashboard', content: <AdminReportsDashboard canExport={canExport} /> },
        { id: 'build', label: 'Build a report', content: <BuildPanel canExport={canExport} /> },
        {
          id: 'history',
          label: 'Exports',
          content: (
            <>
              <h2 className={styles.sectionTitle}>Scheduled</h2>
              <Schedules canManage={canExport} />
              <h2 className={styles.sectionTitle}>Recent</h2>
              <Runs />
            </>
          ),
        },
      ]}
    />
  )
}
