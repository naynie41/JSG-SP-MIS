import { useState } from 'react'
import { CircleCheck, History } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, NoAccess, Page, Segmented, SelectionBar, TwoLine } from '@/components/Console'
import type { PageTab } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { PersonCheck } from '@/features/registry/PersonCheck'
import { useDuplicateQueue } from '@/features/registry/hooks'
import { DecisionBadge, MatchDialog } from '@/features/registry/MatchDecision'
import { matchKey, rowPerson, useDecideMatches } from '@/features/registry/matches'
import type { Match } from '@/features/registry/matches'
import type { DuplicateQueueRow } from '@/features/registry/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { plural } from '@/lib/utils/text'
import { DuplicateProgress } from '@/features/reports/DuplicateProgress'
import styles from '@/features/console/console.module.css'

const PER_PAGE = 25

const asMatch = (row: DuplicateQueueRow): Match => ({ batchId: row.batch.id, row })
const keyOf = (row: DuplicateQueueRow) => matchKey(asMatch(row))

/**
 * The matches of one band. Many can be served at once only where the identity is settled:
 * doing that for possible matches would say "same person" about people nobody has looked at
 * (Decisions §9), so those can only be discarded together, and only after a warning.
 */
function MatchList({ band }: { band: 'exact' | 'probable' }) {
  const { hasPermission } = useAuth()
  const canDecide = hasPermission('beneficiary.create')
  const [state, setState] = useState<'awaiting' | 'decided'>('awaiting')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [discarding, setDiscarding] = useState(false)
  const { decide, progress } = useDecideMatches()
  const { data, isLoading, refetch } = useDuplicateQueue({ band, state, page, per_page: PER_PAGE })

  const rows = data?.items ?? []
  // Read from the live list: a row decided elsewhere must not be decided again.
  const ticked = rows.filter((row) => selected.includes(keyOf(row)) && !row.resolution)
  const open = rows.find((row) => keyOf(row) === openKey)
  const waiting = state === 'awaiting'

  function show(next: { state?: typeof state; page?: number }) {
    setSelected([])
    setState(next.state ?? state)
    setPage(next.page ?? 1)
  }

  async function run(decision: 'serve' | 'skip') {
    setSelected(await decide(ticked.map(asMatch), decision))
    setDiscarding(false)
  }

  const columns: Column<DuplicateQueueRow>[] = [
    ...(waiting && canDecide
      ? [
          {
            key: 'select',
            header: 'Select',
            render: (row: DuplicateQueueRow) => (
              <input
                type="checkbox"
                aria-label={`Select ${rowPerson(row)}`}
                checked={selected.includes(keyOf(row))}
                onChange={(event) =>
                  setSelected(event.target.checked ? [...selected, keyOf(row)] : selected.filter((key) => key !== keyOf(row)))
                }
              />
            ),
          },
        ]
      : []),
    { key: 'person', header: 'Person in the file', render: (row) => <TwoLine main={rowPerson(row)} sub={`Row ${row.row_number}`} /> },
    {
      key: 'match',
      header: 'Matches',
      render: (row) => {
        const found = row.match.candidates.filter((candidate) => candidate.reveal)
        if (found.length === 0) return 'Not available'
        return (
          <TwoLine
            main={found[0].reveal!.full_name}
            sub={found.length > 1 ? `and ${found.length - 1} more` : found[0].reveal!.owner_mda?.name}
          />
        )
      },
    },
    {
      key: 'file',
      header: 'File',
      render: (row) => (
        <Link to={`/imports/${row.batch.id}`} className={styles.link}>
          {row.batch.original_filename ?? 'Open upload'}
        </Link>
      ),
    },
    ...(waiting
      ? []
      : [
          { key: 'decision', header: 'Decision', render: (row: DuplicateQueueRow) => <DecisionBadge row={row} /> },
          { key: 'at', header: 'Decided', render: (row: DuplicateQueueRow) => (row.resolved_at ? formatDay(row.resolved_at) : 'Not recorded') },
        ]),
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => {
        const word = !canDecide || row.batch.status !== 'preview_ready' ? 'View' : waiting ? 'Decide' : 'Change'
        return (
          <Button size="sm" variant="tertiary" aria-label={`${word} ${rowPerson(row)}`} onClick={() => setOpenKey(keyOf(row))}>
            {word}
          </Button>
        )
      },
    },
  ]

  return (
    <>
      <Segmented
        label="Matches"
        value={state}
        onChange={(next) => show({ state: next })}
        options={[
          { value: 'awaiting', label: 'To decide', count: data?.counts[band].awaiting },
          { value: 'decided', label: 'Decided' },
        ]}
      />

      {!isLoading && !data ? (
        <LoadError what="matches" onRetry={() => void refetch()} />
      ) : (
        <ListTable
          key={state}
          caption={band === 'exact' ? 'People already registered' : 'Possible matches'}
          columns={columns}
          rows={rows}
          getRowId={keyOf}
          loading={isLoading}
          empty={<Blank icon={waiting ? CircleCheck : History} title={waiting ? 'Nothing to decide' : 'No decisions yet'} />}
          server={{ page, perPage: PER_PAGE, total: data?.pagination.total ?? 0, onPage: (next) => show({ page: next }) }}
        />
      )}

      <SelectionBar
        count={ticked.length}
        onClear={() => setSelected([])}
        onAll={
          ticked.length < rows.length
            ? { label: `Select all ${rows.length} on this page`, select: () => setSelected(rows.map(keyOf)) }
            : undefined
        }
      >
        <Button size="sm" variant="tertiary" disabled={!!progress} onClick={() => setDiscarding(true)}>
          Discard
        </Button>
        {band === 'exact' && (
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
        {band === 'exact'
          ? 'Nothing is saved from these rows. The existing records do not change.'
          : 'Nothing is saved from these rows. Anyone here who is a different person will not be registered.'}
      </ConfirmDialog>

      {open && (
        <MatchDialog
          key={openKey}
          batchId={open.batch.id}
          row={open}
          thresholds={open.batch.matching_thresholds}
          open={open.batch.status === 'preview_ready'}
          canResolve={canDecide}
          onClose={() => setOpenKey(null)}
        />
      )}
    </>
  )
}

/**
 * People in an upload who may already be registered. Tab counts are the matches still to
 * decide across every upload, not the ones on this page.
 */
export function MdaDuplicateResolutionPage() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('beneficiary.view')
  const { data } = useDuplicateQueue({ state: 'awaiting', page: 1, per_page: 1 }, canView)

  if (!canView) return <NoAccess>You do not have permission to view duplicates</NoAccess>

  const tabs: PageTab[] = [
    {
      id: 'exact',
      label: 'Already registered',
      count: data?.counts.exact.awaiting,
      content: <MatchList key="exact" band="exact" />,
    },
    {
      id: 'possible',
      label: 'Possible matches',
      count: data?.counts.probable.awaiting,
      content: <MatchList key="probable" band="probable" />,
    },
    ...(hasPermission('beneficiary-lookup.view')
      ? [{ id: 'check', label: 'Check a person', content: <PersonCheck /> }]
      : []),
    ...(hasPermission('reporting.view')
      ? [
          {
            id: 'progress',
            label: 'Progress',
            content: <DuplicateProgress canExport={hasPermission('reporting.export')} />,
          },
        ]
      : []),
  ]

  return <Page label="Duplicates" tabs={tabs} />
}
