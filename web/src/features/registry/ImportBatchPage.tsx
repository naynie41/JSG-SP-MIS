import { useState } from 'react'
import { ArrowRight, CircleCheck, FileX } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import {
  Blank,
  BlankPanel,
  ListTable,
  LoadError,
  Loading,
  Muted,
  NoAccess,
  Panel,
  Segmented,
  SelectionBar,
  Stats,
  TwoLine,
} from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { TextareaField } from '@/components/Field/TextareaField'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { Modal } from '@/components/Modal/Modal'
import { DetailPage, Facts } from '@/features/console/Detail'
import { useBack } from '@/features/console/useBack'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { formatWaitedFor } from '@/lib/utils/duration'
import { plural, sentence } from '@/lib/utils/text'
import { IMPORT_STATUS_LABELS, MATCH_BAND_LABELS, titleCase } from './constants'
import { useConfirmActivityImport, useConfirmImport, useImportBatch } from './hooks'
import { ImportMappingPanel } from './ImportMappingPanel'
import { FIELD_LABELS } from './importFields'
import { DecisionBadge, MatchDialog } from './MatchDecision'
import { isFlagged, matchKey, rowPerson, useDecideMatches } from './matches'
import type { BulkDecision } from './matches'
import type { ImportBatch, ImportRow } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

const toDecide = (row: ImportRow) => isFlagged(row) && !row.resolution
// The server also marks a registered duplicate invalid, but that is a decision, not an error.
const hasError = (row: ImportRow) => !row.is_valid && !isFlagged(row)

const FILTERS = {
  review: { label: 'To decide', test: toDecide, empty: 'Nothing to decide' },
  errors: { label: 'Errors', test: hasError, empty: 'No errors' },
  resolved: { label: 'Decided', test: (row: ImportRow) => !!row.resolution, empty: 'No decisions yet' },
  all: { label: 'All rows', test: () => true, empty: 'No rows' },
}
type Filter = keyof typeof FILTERS

/* --------------------------------------------------------------------- rows */

function Rows({ batch }: { batch: ImportBatch }) {
  const { hasPermission } = useAuth()
  const canDecide = hasPermission('beneficiary.create')
  const open = batch.status === 'preview_ready'
  const rows = batch.rows ?? []
  const { decide, progress } = useDecideMatches()

  // The rows to decide are the work, so they come first while there are any.
  const [filter, setFilter] = useState<Filter>(() => (open && rows.some(toDecide) ? 'review' : 'all'))
  const [selected, setSelected] = useState<string[]>([])
  const [openRow, setOpenRow] = useState<number | null>(null)
  const [registering, setRegistering] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [reason, setReason] = useState('')

  const keyOf = (row: ImportRow) => matchKey({ batchId: batch.id, row })
  const visible = rows.filter(FILTERS[filter].test)
  const decidable = visible.filter(isFlagged)
  const ticked = decidable.filter((row) => selected.includes(keyOf(row)))
  const all = (band: 'exact' | 'probable') => ticked.every((row) => row.match.band === band)
  const viewing = rows.find((row) => row.row_number === openRow)

  async function run(decision: BulkDecision, note?: string) {
    const left = await decide(
      ticked.map((row) => ({ batchId: batch.id, row })),
      decision,
      note,
    )
    setSelected(left)
    setRegistering(false)
    setDiscarding(false)
    setReason('')
  }

  const select: Column<ImportRow> = {
    key: 'select',
    header: 'Select',
    render: (row) =>
      isFlagged(row) && (
        <input
          type="checkbox"
          aria-label={`Select ${rowPerson(row)}`}
          checked={selected.includes(keyOf(row))}
          onChange={(event) =>
            setSelected(event.target.checked ? [...selected, keyOf(row)] : selected.filter((key) => key !== keyOf(row)))
          }
        />
      ),
  }

  const columns: Column<ImportRow>[] = [
    ...(open && canDecide && rows.some(isFlagged) ? [select] : []),
    { key: 'person', header: 'Person', render: (row) => <TwoLine main={rowPerson(row)} sub={`Row ${row.row_number}`} /> },
    {
      key: 'lga',
      header: 'LGA',
      render: (row) => (row.preview.lga ? titleCase(row.preview.lga) : <Muted>Missing</Muted>),
    },
    {
      key: 'match',
      header: 'Match',
      render: (row) =>
        isFlagged(row) ? (
          <Badge variant={statusVariant(`match.${row.match.band}`)}>{MATCH_BAND_LABELS[row.match.band]}</Badge>
        ) : (
          <Muted>No match</Muted>
        ),
    },
    {
      key: 'problems',
      header: 'Problems',
      render: (row) =>
        row.errors.length > 0 ? (
          row.errors.map((error) => (
            <div key={`${error.field} ${error.message}`} style={{ minWidth: 220 }}>
              {error.message}
            </div>
          ))
        ) : (
          <Muted>None</Muted>
        ),
    },
    {
      key: 'decision',
      header: 'Decision',
      render: (row) =>
        isFlagged(row) || row.resolution ? (
          <DecisionBadge row={row} />
        ) : (
          <Muted>{row.is_valid ? 'New person' : 'Not saved'}</Muted>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => {
        if (!isFlagged(row)) return null
        const word = !open || !canDecide ? 'View' : row.resolution ? 'Change' : 'Decide'
        return (
          <Button
            size="sm"
            variant="tertiary"
            aria-label={`${word} ${rowPerson(row)}`}
            onClick={() => setOpenRow(row.row_number)}
          >
            {word}
          </Button>
        )
      },
    },
  ]

  return (
    <>
      <Segmented
        label="Rows"
        value={filter}
        onChange={(next) => {
          setFilter(next)
          setSelected([])
        }}
        options={(Object.keys(FILTERS) as Filter[]).map((value) => ({
          value,
          label: FILTERS[value].label,
          count: rows.filter(FILTERS[value].test).length,
        }))}
      />
      <ListTable
        key={filter}
        caption="Rows in this upload"
        columns={columns}
        rows={visible}
        getRowId={keyOf}
        perPage={25}
        search={{ label: 'Search by name', text: rowPerson }}
        empty={<Blank icon={CircleCheck} title={FILTERS[filter].empty} />}
      />

      <SelectionBar
        count={ticked.length}
        onClear={() => setSelected([])}
        onAll={
          ticked.length < decidable.length
            ? { label: `Select all ${decidable.length}`, select: () => setSelected(decidable.map(keyOf)) }
            : undefined
        }
      >
        <Button size="sm" variant="tertiary" disabled={!!progress} onClick={() => setDiscarding(true)}>
          Discard
        </Button>
        {/* Serving says "same person", so many at once only where an identifier settled it;
            registering says "different person", which an exact match never allows. */}
        {all('probable') && (
          <Button size="sm" variant="tertiary" disabled={!!progress} onClick={() => setRegistering(true)}>
            Register as new people
          </Button>
        )}
        {all('exact') && (
          <Button size="sm" loading={!!progress && !discarding} onClick={() => void run('serve')}>
            {progress ? `Saving ${progress.done + 1} of ${progress.total}` : 'Serve these people'}
          </Button>
        )}
      </SelectionBar>

      <ConfirmDialog
        open={discarding}
        title={`Discard ${plural(ticked.length, 'row')}?`}
        confirmLabel="Discard"
        loading={!!progress}
        onConfirm={() => void run('skip')}
        onCancel={() => setDiscarding(false)}
      >
        Nothing is saved from {ticked.length === 1 ? 'this row' : 'these rows'}
      </ConfirmDialog>

      <Modal
        open={registering}
        onClose={() => setRegistering(false)}
        title={`Register ${plural(ticked.length, 'new person', 'new people')}?`}
        footer={
          <>
            <Button variant="tertiary" onClick={() => setRegistering(false)} disabled={!!progress}>
              Cancel
            </Button>
            <Button
              onClick={() => void run('new', reason.trim())}
              loading={!!progress}
              disabled={reason.trim() === ''}
            >
              Register
            </Button>
          </>
        }
      >
        <TextareaField
          label="Why are they different people?"
          required
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Modal>

      {viewing && (
        <MatchDialog
          key={viewing.row_number}
          batchId={batch.id}
          row={viewing}
          thresholds={batch.matching_thresholds}
          open={open}
          canResolve={canDecide}
          onClose={() => setOpenRow(null)}
        />
      )}
    </>
  )
}

/* --------------------------------------------------------------------- page */

/** Which column was read as what, and who said so: the first question when a record is wrong. */
function ColumnsUsed({ mapping }: { mapping: ImportBatch['mapping'] }) {
  if (!mapping?.confirmed_at) return null
  return (
    <div className={styles.below}>
      <Panel title="Columns used" aside={mapping.confirmed_by && `Matched by ${mapping.confirmed_by}`}>
        <Facts
          items={Object.entries(mapping.column_map ?? {})
            .filter(([, header]) => header !== null)
            .map(([field, header]) => ({ label: FIELD_LABELS[field] ?? sentence(field), value: header }))}
        />
      </Panel>
    </div>
  )
}

/** One upload: match its columns, decide its duplicates, then save its people. */
export function ImportBatchPage() {
  const { id } = useParams<{ id: string }>()
  const { hasPermission } = useAuth()
  const canView = hasPermission('beneficiary.view')
  const navigate = useNavigate()
  const back = useBack({ label: 'Uploads', to: '/mda/beneficiaries?tab=imports' }, { label: 'Uploads', to: '/imports' })
  const { data: batch, isLoading, refetch } = useImportBatch(id, canView)
  const confirmImport = useConfirmImport()
  const confirmActivity = useConfirmActivityImport()
  const [confirming, setConfirming] = useState(false)

  if (!canView) return <NoAccess>You do not have permission to view uploads</NoAccess>
  if (isLoading) return <Loading label="Loading upload" />
  if (!batch) return <LoadError what="this upload" onRetry={() => void refetch()} />

  const { id: batchId, status, summary } = batch
  const rows = batch.rows ?? []
  const ready = status === 'preview_ready'
  const working = status === 'pending' || status === 'processing' || status === 'committing'
  const saving = confirmImport.isPending || confirmActivity.isPending
  const undecided = rows.filter(toDecide).length
  // Uploaded while creating an activity: saving also creates it (Decisions §10).
  const newActivity = batch.activity_id === null ? batch.draft_activity_name : null

  function save() {
    setConfirming(false)
    if (newActivity) {
      confirmActivity.mutate(batchId, { onSuccess: ({ activity }) => navigate(`/activities/${activity.id}`) })
    } else {
      confirmImport.mutate(batchId)
    }
  }

  return (
    <DetailPage
      title={batch.original_filename}
      back={back}
      badges={<Badge variant={statusVariant(`batch.${status}`)}>{IMPORT_STATUS_LABELS[status] ?? sentence(status)}</Badge>}
      sub={newActivity ? `New activity: ${newActivity}` : batch.created_at && `Uploaded ${formatDay(batch.created_at)}`}
      actions={
        ready &&
        hasPermission('beneficiary.create') && (
          <>
            {undecided > 0 && (
              <Link to={`/imports/${batchId}/adjudicate`} className={styles.link}>
                Decide one by one
              </Link>
            )}
            <Button rightIcon={ArrowRight} loading={saving} onClick={() => setConfirming(true)}>
              {newActivity ? 'Create activity and save' : 'Save people'}
            </Button>
          </>
        )
      }
    >
      {batch.error && (
        <p className={styles.alert} role="alert">
          {batch.error}
        </p>
      )}

      {status === 'mapping_required' ? (
        <ImportMappingPanel batchId={batchId} />
      ) : working && batch.processing_stalled ? (
        // Past the time checking could take, nothing has failed: nobody has picked it up.
        <p className={styles.warn} role="alert">
          Not started after {formatWaitedFor(batch.processing_for_seconds)}. Your file is safe. Ask your system
          administrator to check the queue worker
        </p>
      ) : working ? (
        <Loading label={status === 'committing' ? 'Saving people' : 'Checking the file'} />
      ) : (
        <>
          <Stats
            label="Upload"
            items={[
              { label: 'Rows', value: summary.total_rows.toLocaleString() },
              ...(ready
                ? [
                    { label: 'Ready to save', value: summary.valid_rows.toLocaleString() },
                    { label: 'To decide', value: undecided.toLocaleString() },
                  ]
                : [
                    { label: 'New people', value: summary.committed_rows.toLocaleString() },
                    { label: 'Asked to serve', value: summary.served_rows.toLocaleString() },
                    { label: 'Already yours', value: (summary.own_rows ?? 0).toLocaleString() },
                    { label: 'Discarded', value: summary.skipped_rows.toLocaleString() },
                  ]),
              { label: 'With errors', value: rows.filter(hasError).length.toLocaleString() },
            ]}
          />
          {newActivity && batch.target_mismatch && (
            <p className={`${styles.warn} ${styles.above}`}>
              This file has {plural(summary.total_rows, 'row')}. The activity's target is{' '}
              {(batch.draft_target_beneficiaries ?? 0).toLocaleString()}
            </p>
          )}
          {rows.length > 0 ? <Rows batch={batch} /> : <BlankPanel icon={FileX} title="No rows to show" />}
          <ColumnsUsed mapping={batch.mapping} />
        </>
      )}

      <ConfirmDialog
        open={confirming}
        title={newActivity ? `Create ${newActivity} and save its people?` : 'Save these people?'}
        confirmLabel={newActivity ? 'Create and save' : 'Save people'}
        loading={saving}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      >
        <div className={layout.form}>
          <p>
            {plural(summary.valid_rows, 'row is', 'rows are')} ready. People you chose to serve are sent to the agency
            that owns their record. This cannot be undone.
          </p>
          {undecided > 0 && (
            <p className={layout.alert} data-variant="warning">
              {plural(undecided, 'row has', 'rows have')} no decision and will be discarded
            </p>
          )}
        </div>
      </ConfirmDialog>
    </DetailPage>
  )
}
