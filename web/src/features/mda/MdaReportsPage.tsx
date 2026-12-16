import { useState } from 'react'
import { FileText } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess, Page, Panel } from '@/components/Console'
import type { PageTab } from '@/components/Console'
import { SelectField } from '@/components/Field/SelectField'
import { ReportHistory } from '@/features/console/reports'
import { ReportBuilderPanel } from '@/features/reports/ReportBuilderPanel'
import { useMonthlyProjectReport, useReportDatasets } from '@/features/reports/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { MdaReportsDashboard } from './MdaReportsDashboard'
import styles from '@/features/console/console.module.css'

/** Subjects answered better elsewhere: People covers the registry, Duplicates has its own Progress tab. */
const ELSEWHERE = new Set(['beneficiaries', 'duplicates'])

/** The last twelve finished months. A part month beside full ones reads as a collapse, so it is left out. */
function finishedMonths() {
  const now = new Date()
  return Array.from({ length: 12 }, (_, back) => {
    const month = new Date(now.getFullYear(), now.getMonth() - 1 - back, 1)
    return {
      value: `${month.getFullYear()}-${month.getMonth() + 1}`,
      label: month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    }
  })
}

function MonthlyPanel() {
  const generate = useMonthlyProjectReport()
  const [months] = useState(finishedMonths)
  const [chosen, setChosen] = useState(months[0].value)

  function create() {
    const [year, month] = chosen.split('-').map(Number)
    generate.mutate({ year, month })
  }

  return (
    <Panel title="Monthly project report">
      <div className={styles.form}>
        <p>One PDF with each project's results for the month, the change from the month before, and its target</p>
        <SelectField label="Month" value={chosen} options={months} onChange={(event) => setChosen(event.target.value)} />
        <Button leftIcon={FileText} onClick={create} loading={generate.isPending}>
          Create report
        </Button>
      </div>
    </Panel>
  )
}

function BuildPanel() {
  const { data, isLoading, refetch } = useReportDatasets()

  if (isLoading) return <Loading label="Loading report subjects" />
  if (!data) return <LoadError what="report subjects" onRetry={() => void refetch()} />

  return (
    <Panel title="New report">
      <ReportBuilderPanel
        plain
        canExport
        exportSummary
        peopleProfileOnly
        datasets={data.filter((dataset) => !ELSEWHERE.has(dataset.key))}
      />
    </Panel>
  )
}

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
          { id: 'monthly', label: 'Monthly report', content: <MonthlyPanel /> },
          { id: 'build', label: 'Build a report', content: <BuildPanel /> },
        ]
      : []),
    { id: 'history', label: 'Exports', content: <ReportHistory canManage={canExport} /> },
  ]

  return <Page label="Reports" tabs={tabs} />
}
