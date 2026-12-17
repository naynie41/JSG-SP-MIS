import { NoAccess, Page } from '@/components/Console'
import { AdminReportsDashboard } from '@/features/admin/AdminReportsDashboard'
import { ReportHistory } from '@/features/console/reports'
import { BuildReport, MonthlyReport } from '@/features/reports/ReportTabs'
import { useAuth } from '@/lib/auth/AuthProvider'

/** State-wide reports. The server decides the scope of every figure, subject and file. */
export function OversightReportsPage() {
  const { hasPermission } = useAuth()
  const canExport = hasPermission('reporting.export')

  if (!hasPermission('reporting.view')) return <NoAccess>You do not have permission to view reports</NoAccess>

  return (
    <Page
      label="Reports"
      tabs={[
        { id: 'dashboard', label: 'Dashboard', content: <AdminReportsDashboard canExport={canExport} /> },
        ...(canExport
          ? [
              { id: 'monthly', label: 'Monthly report', content: <MonthlyReport /> },
              { id: 'build', label: 'Build a report', content: <BuildReport /> },
            ]
          : []),
        { id: 'history', label: 'Exports', content: <ReportHistory canManage={canExport} /> },
      ]}
    />
  )
}
