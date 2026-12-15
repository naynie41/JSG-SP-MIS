import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { BarChart3, FileDown, Table2 } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Badge } from '@/components/Badge/Badge'
import { SelectField } from '@/components/Field/SelectField'
import { Spinner } from '@/components/Spinner/Spinner'
import { Icon } from '@/components/Icon/Icon'
import { BuilderPanel } from './ReportPanels'
import { SegmentFilters } from './SegmentFilters'
import { useExportSegment, useRegisterProfile, useSegmentDimensions, useSegmentPreview } from './hooks'
import type {
  AdHocDataset,
  ReportFormat,
  SegmentBreakdown,
  SegmentDefinitionInput,
  SegmentFilterInput,
  SegmentPreview,
} from './types'
import styles from './reports.module.css'

const FORMATS: { value: ReportFormat; label: string }[] = [
  { value: 'csv', label: 'CSV' },
  { value: 'xlsx', label: 'Excel' },
  { value: 'pdf', label: 'PDF' },
]

const PEOPLE = '__people__'

interface ReportBuilderPanelProps {
  /** Whitelisted aggregate datasets available to the caller's scope. */
  datasets: AdHocDataset[]
  canExport: boolean
  /**
   * Open a People export with headline counts under the state crest. Off by default,
   * so a console that does not ask for it produces the same files it always did.
   */
  exportSummary?: boolean
  /**
   * Reduce the People subject to one act: download a PDF picture of the whole register.
   *
   * No filters, no breakdown, no format choice and no row preview — the question is
   * "who is on the register", and the answer is a set of charts. The ad-hoc segment
   * builder still exists for anyone who needs to filter; it is simply not what this
   * console offers here.
   *
   * Off by default, so the administration console keeps the full builder.
   */
  peopleProfileOnly?: boolean
  /**
   * A purpose-built report for a subject, shown instead of the generic group-and-total
   * builder. For subjects where "group by" and "measure" are not the questions anyone
   * brings — the duplicate review queue, for one.
   */
  subjectPanels?: Partial<Record<string, ReactNode>>
  /** Controls only, without the explanatory lines (the administration console). */
  plain?: boolean
}

/**
 * One place to build a report (PRD FR-RPT-03).
 *
 * Two builders used to sit in separate tabs, and the difference between them was a
 * distinction of implementation, not of intent: one aggregates a whitelisted dataset,
 * the other filters people. An officer does not arrive thinking "I need the ad-hoc
 * aggregator"; they arrive with a question about a subject. So the subject is the first
 * choice, and the right builder follows from it.
 */
export function ReportBuilderPanel({
  datasets,
  canExport,
  exportSummary = false,
  peopleProfileOnly = false,
  subjectPanels,
  plain = false,
}: ReportBuilderPanelProps) {
  const [subject, setSubject] = useState<string>(PEOPLE)
  const customPanel = subject === PEOPLE ? undefined : subjectPanels?.[subject]

  const subjects = useMemo(
    () => [
      { value: PEOPLE, label: 'People in the registry' },
      ...datasets.map((d) => ({ value: d.key, label: d.label })),
    ],
    [datasets],
  )

  return (
    <div className={styles.builder}>
      <div className={styles.builderSubject}>
        <SelectField
          label={plain ? 'Report on' : 'What are you reporting on?'}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          options={subjects}
          helper={
            plain
              ? undefined
              : subject === PEOPLE
              ? peopleProfileOnly
                ? 'A PDF picture of everyone on your register — gender and age, status, source and location.'
                : 'Filter the people in your scope, then export the result.'
              : customPanel
                ? 'See where this stands, narrow it if you need to, then export it.'
                : 'Group and count this data, then export the result.'
          }
        />
      </div>

      {subject === PEOPLE ? (
        peopleProfileOnly ? (
          <RegisterProfilePanel canExport={canExport} />
        ) : (
          // Filtering the registry only previews until Export is pressed, and the server
          // gates that, so this stays available on `reporting.view` as it always has.
          <SegmentBuilder exportSummary={exportSummary} plain={plain} />
        )
      ) : customPanel ? (
        // The panel gates its own export on the permission it needs.
        customPanel
      ) : canExport ? (
        <BuilderPanel datasets={datasets} initialDataset={subject} key={subject} plain={plain} />
      ) : (
        <p className={styles.muted}>
          Generating and exporting reports needs the reporting export permission.
        </p>
      )}
    </div>
  )
}

/* --------------------------------------------------- people in the register (PDF) */

/**
 * One button, and deliberately nothing else.
 *
 * The question this answers — who is on our register — has no parameters. Offering
 * filters, a breakdown picker and a format select for it invited an officer to compose
 * something before they could ask the only question the screen exists for, and the
 * answer was a spreadsheet of totals rather than a picture.
 *
 * What it produces is charts: gender against age first, then status, source and
 * location. It carries no personal records at all, which is why it needs nothing beyond
 * the ordinary reporting export permission.
 */
function RegisterProfilePanel({ canExport }: { canExport: boolean }) {
  const profile = useRegisterProfile()

  if (!canExport) {
    return <p className={styles.muted}>Generating this report needs the reporting export permission.</p>
  }

  return (
    <div className={styles.segment}>
      <div className={styles.segmentNotice}>
        <Badge variant="neutral">Counts only — no individual records</Badge>
        <Badge variant="neutral">PDF</Badge>
      </div>

      <p className={styles.segmentIdle}>
        A PDF of everyone on your register as charts: the gender and age pyramid, then status, how people were
        registered, and where they are. It opens with the state crest and ends with the full breakdown in figures.
      </p>

      <div>
        <Button leftIcon={FileDown} onClick={() => profile.mutate()} loading={profile.isPending}>
          Download the PDF
        </Button>
      </div>

      <p className={styles.segmentIdle}>
        No filters and no options — this report always covers your whole scope. To report on part of it, choose another
        subject above.
      </p>
    </div>
  )
}

/* ------------------------------------------------------------ the people builder */

function SegmentBuilder({ exportSummary, plain }: { exportSummary: boolean; plain: boolean }) {
  const catalogue = useSegmentDimensions()
  const preview = useSegmentPreview()
  const exportSegment = useExportSegment()

  const [filters, setFilters] = useState<Record<string, SegmentFilterInput>>({})
  const [breakdown, setBreakdown] = useState('')
  const [format, setFormat] = useState<ReportFormat>('csv')
  const [showChart, setShowChart] = useState(false)

  const dimensions = catalogue.data?.dimensions ?? []
  const result = preview.data as SegmentPreview | undefined

  const definition: SegmentDefinitionInput = useMemo(
    () => ({ filters, breakdown: breakdown === '' ? null : breakdown }),
    [filters, breakdown],
  )

  if (catalogue.isLoading) {
    return (
      <div className={styles.dashLoading}>
        <Spinner size={20} label="Loading filters" />
      </div>
    )
  }

  const tier = catalogue.data?.tier ?? 'aggregate'
  const guardOn = catalogue.data?.cell_size_guard ?? true
  const minimum = catalogue.data?.minimum_cell_size ?? 5

  return (
    <div className={styles.segment}>
      <div className={styles.segmentNotice}>
        <Badge variant={tier === 'rows' ? 'info' : 'neutral'}>
          {tier === 'rows' ? 'You can see individual records' : 'Counts only — no individual records'}
        </Badge>
        {catalogue.data?.reveal_pii === false && <Badge variant="neutral">NIN and BVN hidden</Badge>}
        {guardOn && <Badge variant="neutral">Small groups hidden (fewer than {minimum} people)</Badge>}
      </div>

      <SegmentFilters dimensions={dimensions} value={filters} onChange={setFilters} plain={plain} />

      <div className={styles.segmentRun}>
        <SelectField
          label="Break down by"
          value={breakdown}
          onChange={(event) => setBreakdown(event.target.value)}
          options={[
            { value: '', label: 'None' },
            ...dimensions
              .filter(
                (d) =>
                  d.groupable !== false && (d.kind === 'enum' || d.kind === 'lookup'),
              )
              .map((d) => ({ value: d.key, label: d.label })),
          ]}
        />
        <SelectField
          label="Export as"
          value={format}
          onChange={(event) => setFormat(event.target.value as ReportFormat)}
          options={FORMATS}
        />
        <Button onClick={() => preview.mutate(definition)} loading={preview.isPending}>
          Run report
        </Button>
        <Button
          variant="secondary"
          onClick={() => exportSegment.mutate({ definition, format, summary: exportSummary })}
          loading={exportSegment.isPending}
        >
          Export
        </Button>
      </div>

      {exportSummary && (
        <p className={styles.segmentIdle}>
          {format === 'csv'
            ? 'A CSV file carries the rows only. Choose Excel or PDF for a file that opens with the state crest and a summary of the people in it.'
            : 'The file opens with the state crest and a summary: how many people, then gender, age group, household, status, how they were registered and LGA.'}
        </p>
      )}

      {result ? (
        <SegmentResult
          result={result}
          showChart={showChart}
          onToggleChart={() => setShowChart((v) => !v)}
        />
      ) : plain ? null : (
        <p className={styles.segmentIdle}>
          Add the filters you need, then run the report to see who matches.
        </p>
      )}
    </div>
  )
}

function SegmentResult({
  result,
  showChart,
  onToggleChart,
}: {
  result: SegmentPreview
  showChart: boolean
  onToggleChart: () => void
}) {
  return (
    <div className={styles.segmentResult}>
      <div className={styles.resultHead}>
        <p className={styles.resultTotal}>
          {result.total_suppressed ? (
            <>
              Fewer than {result.minimum_cell_size} people match, so the count is hidden
              to protect them.
            </>
          ) : (
            <>
              <strong>{result.total?.toLocaleString()}</strong> matching beneficiaries
            </>
          )}
        </p>
        {result.breakdown && !result.breakdown.unsupported && (
          <Button size="sm" variant="tertiary" onClick={onToggleChart}>
            <Icon icon={showChart ? Table2 : BarChart3} size={16} />
            {showChart ? 'Hide chart' : 'Show chart'}
          </Button>
        )}
      </div>

      {showChart && result.breakdown && <BreakdownChart breakdown={result.breakdown} />}

      {result.tier === 'aggregate' ? (
        <p className={styles.muted}>
          Your account sees counts and breakdowns, not the list of people
          themselves.
        </p>
      ) : result.rows.length === 0 ? (
        <p className={styles.muted}>No beneficiaries match these filters.</p>
      ) : (
        <div className={styles.tableScroll}>
          <table className={styles.resultTable}>
            <thead>
              <tr>
                {result.columns.map((column) => (
                  <th key={column.key} scope="col">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, index) => (
                <tr key={index}>
                  {result.columns.map((column) => (
                    <td key={column.key}>{row[column.key] ?? '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function BreakdownChart({ breakdown }: { breakdown: SegmentBreakdown }) {
  const max = Math.max(1, ...breakdown.groups.map((g) => g.count ?? 0))

  return (
    <figure className={styles.breakdown}>
      <figcaption className={styles.breakdownTitle}>By {breakdown.label}</figcaption>
      <ul className={styles.breakdownList}>
        {breakdown.groups.map((group) => (
          <li key={group.key} className={styles.breakdownRow}>
            <span className={styles.breakdownLabel}>{group.label}</span>
            <span className={styles.breakdownTrack} aria-hidden>
              <span
                className={group.suppressed ? styles.breakdownBarHeld : styles.breakdownBar}
                style={{ width: group.suppressed ? '100%' : `${((group.count ?? 0) / max) * 100}%` }}
              />
            </span>
            <span className={styles.breakdownValue}>
              {group.suppressed ? `< ${breakdown.minimum}` : group.count?.toLocaleString()}
            </span>
          </li>
        ))}
      </ul>
      {breakdown.suppressed_groups > 0 && (
        <p className={styles.muted}>
          {breakdown.suppressed_groups} group{breakdown.suppressed_groups === 1 ? '' : 's'} hidden
          — fewer than {breakdown.minimum} people each.
        </p>
      )}
    </figure>
  )
}
