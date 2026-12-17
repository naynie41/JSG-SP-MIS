import { useState } from 'react'
import { Copy, Download } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Blank, BlankPanel, FilterSelect, ListTable, LoadError, Loading, PageActions, Panel, Stats, consoleStyles } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { RadioGroup } from '@/components/Field/RadioGroup'
import { Modal } from '@/components/Modal/Modal'
import { BarPanel, COLOR, Split } from '@/features/console/charts'
import { useDuplicateReview, useExportDuplicateReview } from '@/features/reports/hooks'
import type {
  DuplicateBand,
  DuplicateReviewBatch,
  DuplicateReviewFilterInput,
  DuplicateReviewReport,
  ReportFormat,
} from '@/features/reports/types'
import { MATCH_BAND_LABELS, RESOLUTION_LABELS } from '@/features/registry/constants'
import { formatDay } from '@/lib/utils/datetime'
import styles from '@/features/console/console.module.css'

const count = (value: number) => value.toLocaleString()

function duration(hours: number | null): string {
  if (hours === null) return 'None yet'
  if (hours < 1) return 'Under an hour'
  if (hours < 48) return `${Number(hours.toFixed(1))} hours`
  return `${Number((hours / 24).toFixed(1))} days`
}

const COLUMNS: Column<DuplicateReviewBatch>[] = [
  { key: 'file', header: 'File', render: (b) => <strong>{b.file}</strong> },
  { key: 'uploaded', header: 'Uploaded', render: (b) => (b.uploaded_at ? formatDay(b.uploaded_at) : 'Not recorded') },
  { key: 'exact', header: MATCH_BAND_LABELS.exact, align: 'right', render: (b) => count(b.exact) },
  { key: 'probable', header: 'Possible matches', align: 'right', render: (b) => count(b.probable) },
  { key: 'decided', header: 'Decided', align: 'right', render: (b) => count(b.decided) },
  { key: 'awaiting', header: 'To decide', align: 'right', render: (b) => count(b.awaiting) },
]

const AGENCY: Column<DuplicateReviewBatch> = { key: 'mda', header: 'Agency', render: (b) => b.mda ?? 'Not recorded' }

function Figures({ report }: { report: DuplicateReviewReport }) {
  const { totals } = report
  // A reader of one agency needs no agency column, and only that reader's matches are "yours".
  const everyAgency = report.scope.kind !== 'mda'
  const columns = everyAgency ? [COLUMNS[0], AGENCY, ...COLUMNS.slice(1)] : COLUMNS
  const decisionLabel = (key: string) =>
    everyAgency && key === 'own' ? 'Already registered by them' : (RESOLUTION_LABELS[key] ?? key)

  return (
    <>
      <Stats
        label="Matches"
        items={[
          { label: 'Matches found', value: count(totals.surfaced) },
          { label: 'To decide', value: count(totals.awaiting) },
          { label: 'Decided', value: count(totals.decided) },
          { label: 'Upload closed first', value: count(totals.closed_undecided) },
          { label: 'Usual time to decide', value: duration(report.median_hours_to_decide) },
        ]}
      />
      <div className={styles.grid}>
        <Panel title="Matches found">
          <div className={styles.stack}>
            <Split
              title="By type"
              total={totals.surfaced}
              parts={[
                { label: 'already registered', value: totals.exact, color: COLOR.main },
                { label: 'possible matches', value: totals.probable, color: COLOR.second },
              ]}
            />
            <Split
              title="By progress"
              total={totals.surfaced}
              parts={[
                { label: 'decided', value: totals.decided, color: COLOR.main },
                { label: 'to decide', value: totals.awaiting, color: COLOR.attention },
                { label: 'upload closed first', value: totals.closed_undecided, color: COLOR.rest },
              ]}
            />
          </div>
        </Panel>
        <BarPanel
          title="Decisions"
          unit="matches"
          rows={Object.entries(report.decisions)
            .filter(([, value]) => value > 0)
            .map(([key, value]) => ({ label: decisionLabel(key), value }))}
        />
      </div>
      {totals.awaiting > 0 && (
        <div className={styles.below}>
          <BarPanel
            title="How long they have waited"
            unit="matches"
            rows={report.waiting.map(({ label, count: value }) => ({ label, value }))}
          />
        </div>
      )}
      <h2 className={styles.sectionTitle}>Uploads with matches</h2>
      <ListTable
        caption="Uploads with matches"
        columns={columns}
        rows={report.batches}
        getRowId={(batch) => batch.id}
        empty={<Blank icon={Copy} title="No uploads with matches" />}
      />
      {report.batches.length < report.batches_total && (
        <p className={`${styles.note} ${styles.below}`}>
          The {count(report.batches.length)} uploads with the most to decide, of {count(report.batches_total)}
        </p>
      )}
    </>
  )
}

/** Where the matches stand (FR-DUP): found, waiting, decided. Counts only, never who matched. */
export function DuplicateProgress({ canExport }: { canExport: boolean }) {
  const [filter, setFilter] = useState<DuplicateReviewFilterInput>({})
  const [exporting, setExporting] = useState(false)
  const [format, setFormat] = useState<ReportFormat>('pdf')
  const { date_from: from, date_to: to, band } = filter
  const backwards = !!from && !!to && to < from
  const { data, isLoading, refetch } = useDuplicateReview(filter, !backwards)
  const save = useExportDuplicateReview()

  const filtered = !!(from || to || band)
  const set = (changes: DuplicateReviewFilterInput) =>
    setFilter(
      Object.fromEntries(Object.entries({ ...filter, ...changes }).filter(([, value]) => value)) as DuplicateReviewFilterInput,
    )

  if (isLoading) return <Loading label="Loading progress" />
  if (!data && !backwards) return <LoadError what="progress" onRetry={() => void refetch()} />
  if (data?.totals.surfaced === 0 && !filtered) return <BlankPanel icon={Copy} title="No matches found yet" />

  return (
    <>
      {canExport && (
        <PageActions>
          <Button variant="tertiary" leftIcon={Download} disabled={backwards} onClick={() => setExporting(true)}>
            Export
          </Button>
        </PageActions>
      )}

      <div className={consoleStyles.filters} role="group" aria-label="Filter matches">
        <FilterSelect
          label="All matches"
          options={[
            { value: 'exact', label: MATCH_BAND_LABELS.exact },
            { value: 'probable', label: 'Possible matches' },
          ]}
          value={band ?? ''}
          onChange={(value) => set({ band: value as DuplicateBand })}
        />
        <input
          type="date"
          className={consoleStyles.control}
          aria-label="Found from"
          title="Found from"
          max={to}
          value={from ?? ''}
          onChange={(event) => set({ date_from: event.target.value })}
        />
        <input
          type="date"
          className={consoleStyles.control}
          aria-label="Found to"
          title="Found to"
          min={from}
          value={to ?? ''}
          onChange={(event) => set({ date_to: event.target.value })}
        />
      </div>

      {backwards ? (
        <p className={styles.alert} role="alert">
          The end date is before the start date
        </p>
      ) : data?.totals.surfaced === 0 ? (
        <BlankPanel
          icon={Copy}
          title="No matches"
          action={
            <Button variant="tertiary" onClick={() => setFilter({})}>
              Clear filters
            </Button>
          }
        />
      ) : (
        data && <Figures report={data} />
      )}

      <Modal
        open={exporting}
        onClose={() => setExporting(false)}
        title="Export progress"
        footer={
          <>
            <Button variant="tertiary" onClick={() => setExporting(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate({ filter, format }, { onSuccess: () => setExporting(false) })}>
              Export
            </Button>
          </>
        }
      >
        <RadioGroup
          label="Format"
          name="progress-format"
          value={format}
          onChange={(value) => setFormat(value as ReportFormat)}
          options={[
            { value: 'pdf', label: 'PDF' },
            { value: 'xlsx', label: 'Excel' },
            { value: 'csv', label: 'CSV' },
          ]}
        />
      </Modal>
    </>
  )
}
