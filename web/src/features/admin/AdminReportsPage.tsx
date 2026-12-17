import { LoadError, Loading, Page, Panel } from '@/components/Console'
import { ReportHistory } from '@/features/console/reports'
import { ReportBuilderPanel } from '@/features/reports/ReportBuilderPanel'
import { useReportDatasets } from '@/features/reports/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { AdminReportsDashboard } from './AdminReportsDashboard'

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
          content: <ReportHistory canManage={canExport} />,
        },
      ]}
    />
  )
}
