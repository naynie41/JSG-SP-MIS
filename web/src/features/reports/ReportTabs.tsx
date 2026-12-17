import { useState } from 'react'
import { FileText } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, Panel } from '@/components/Console'
import { SelectField } from '@/components/Field/SelectField'
import { ReportBuilderPanel } from './ReportBuilderPanel'
import { useMonthlyProjectReport, useReportDatasets } from './hooks'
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

export function MonthlyReport() {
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

export function BuildReport() {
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
