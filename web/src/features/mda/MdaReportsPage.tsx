import { NoAccess, Page } from '@/components/Console'
import type { PageTab } from '@/components/Console'
import { ReportHistory } from '@/features/console/reports'
import { BuildReport, MonthlyReport } from '@/features/reports/ReportTabs'
import { useAuth } from '@/lib/auth/AuthProvider'
import { MdaReportsDashboard } from './MdaReportsDashboard'

/**
 * This organisation's reports. The server decides the scope: every figure, subject and file
 * covers its own data only. Summary files hold no personal records; the list of people is
 * exported from Beneficiaries, under its own permission.
 */
export function MdaReportsPage() {
  const { hasPermission } = useAuth()
  const canExport = hasPermission('reporting.export')

  if (!hasPermission('reporting.view')) return <NoAccess>You do not have permission to view reports</NoAccess>

  const tabs: PageTab[] = [
    { id: 'dashboard', label: 'Dashboard', content: <MdaReportsDashboard canExport={canExport} /> },
    ...(canExport
      ? [
          { id: 'monthly', label: 'Monthly report', content: <MonthlyReport /> },
          { id: 'build', label: 'Build a report', content: <BuildReport /> },
        ]
      : []),
    { id: 'history', label: 'Exports', content: <ReportHistory canManage={canExport} /> },
  ]

  return <Page label="Reports" tabs={tabs} />
}
