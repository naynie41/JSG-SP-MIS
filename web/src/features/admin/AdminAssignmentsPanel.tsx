import { useState } from 'react'
import { LibraryBig } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { Blank, BlankPanel, consoleStyles, LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { Checkbox } from '@/components/Field/Checkbox'
import { AGENCY_TYPE_LABELS } from '@/features/mdas/agency'
import { useMdas } from '@/features/mdas/hooks'
import type { Mda } from '@/features/mdas/types'
import { useAllProgrammes, useMdaAssignments, useSaveMdaAssignments } from '@/features/programmes/hooks'
import type { AssignmentSource, Programme } from '@/features/programmes/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { plural } from '@/lib/utils/text'
import { ApiError } from '@/types/api'
import styles from '@/features/console/console.module.css'

/** Where an assignment came from, in the words an administrator needs before unticking. */
const SOURCE_LABEL: Record<AssignmentSource, string> = {
  inventory: 'From inventory',
  derived: 'Already running it',
  mda: 'Their own programme',
  assignment: 'Assigned here',
}

/**
 * Which catalogue programmes an MDA may deliver (Decisions §10, revised 2026-11-05).
 *
 * What is ticked is what that MDA can choose, anywhere. Administrators push; there is no
 * self-service and no request queue here.
 */
export function AdminAssignmentsPanel({ startWith = '' }: { startWith?: string }) {
  const { hasPermission } = useAuth()
  const canAssign = hasPermission('programme.edit')
  const mdas = useMdas(canAssign)
  const [chosen, setChosen] = useState(startWith)
  const [search, setSearch] = useState('')

  if (!canAssign) return <NoAccess>You do not have permission to assign programmes.</NoAccess>
  if (mdas.isLoading) return <Loading label="Loading MDAs" />
  if (!mdas.data) return <LoadError what="MDAs" onRetry={() => void mdas.refetch()} />
  if (mdas.data.length === 0) return <BlankPanel icon={LibraryBig} title="Add an MDA first" />

  const mda = mdas.data.find((entry) => entry.id === chosen) ?? mdas.data[0]
  const term = search.trim().toLowerCase()
  const found = mdas.data.filter((entry) => entry.name.toLowerCase().includes(term))

  return (
    <div className={styles.duo}>
      <div>
        <input
          type="search"
          className={`${consoleStyles.control} ${styles.wide}`}
          placeholder="Find an MDA"
          aria-label="Find an MDA"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {found.length > 0 ? (
          <div className={`${styles.pick} ${styles.pickTall}`} role="group" aria-label="MDAs">
            {found.map((entry) => (
              <button key={entry.id} type="button" aria-pressed={entry === mda} onClick={() => setChosen(entry.id)}>
                <span>
                  {entry.name}
                  <small>{AGENCY_TYPE_LABELS[entry.type]}</small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className={`${styles.note} ${styles.below}`}>No MDA matches</p>
        )}
      </div>
      {/* Remounted per MDA: one MDA's draft must never be saved to another. */}
      <MdaProgrammes key={mda.id} mda={mda} />
    </div>
  )
}

function MdaProgrammes({ mda }: { mda: Mda }) {
  const catalogue = useAllProgrammes()
  const assignments = useMdaAssignments(mda.id)

  if (catalogue.isLoading || assignments.isLoading) return <Loading label="Loading programmes" />
  if (!catalogue.data || !assignments.data) {
    return (
      <LoadError
        what="programmes"
        onRetry={() => {
          void catalogue.refetch()
          void assignments.refetch()
        }}
      />
    )
  }
  if (catalogue.data.length === 0) return <BlankPanel icon={LibraryBig} title="No programmes yet" />

  return <Editor mda={mda} programmes={catalogue.data} assigned={assignments.data.programmes} />
}

function Editor({ mda, programmes, assigned }: { mda: Mda; programmes: Programme[]; assigned: Programme[] }) {
  const save = useSaveMdaAssignments()
  const [search, setSearch] = useState('')
  // Null until something is ticked: until then the saved list is the state, so a refetch
  // while someone is reading does not look like an edit.
  const [draft, setDraft] = useState<Set<string> | null>(null)
  const [blocking, setBlocking] = useState<string[]>([])

  const saved = new Map(assigned.map((programme) => [programme.id, programme]))
  const selected = draft ?? new Set(saved.keys())
  const added = [...selected].filter((id) => !saved.has(id)).length
  const removed = [...saved.keys()].filter((id) => !selected.has(id)).length
  const dirty = added + removed > 0

  const term = search.trim().toLowerCase()
  // Saved ones first, so what the MDA offers is not scattered through the catalogue. By
  // what is saved, not ticked: a row must not jump away from the pointer.
  const visible = programmes
    .filter((programme) => programme.name.toLowerCase().includes(term))
    .sort((a, b) => Number(saved.has(b.id)) - Number(saved.has(a.id)) || a.name.localeCompare(b.name))

  function toggle(id: string) {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    setBlocking([])
    setDraft(next)
  }

  function submit() {
    setBlocking([])
    save.mutate(
      { mdaId: mda.id, programmeIds: [...selected] },
      {
        onSuccess: () => setDraft(null),
        onError: (error) => {
          // 409: the MDA still runs something being unticked. The response names those
          // activities, the only part anyone can act on, so they go on the page.
          if (error instanceof ApiError && error.code === 'PROGRAMME_ASSIGNMENT_IN_USE') {
            setBlocking(error.details.map((detail) => detail.message))
          }
        },
      },
    )
  }

  return (
    <Panel title={mda.name} aside={`${selected.size} of ${programmes.length} programmes`}>
      {blocking.length > 0 && (
        <div className={styles.alert} role="alert">
          <strong>Nothing was changed. These activities are still running:</strong>
          <ul>
            {blocking.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      )}

      <input
        type="search"
        className={`${consoleStyles.control} ${styles.wide}`}
        placeholder="Find a programme"
        aria-label="Find a programme"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      {selected.size === 0 && (
        <p className={styles.warn}>With no programmes, this MDA cannot create an activity or run an import.</p>
      )}

      {visible.length === 0 ? (
        <Blank icon={LibraryBig} title="No matches" />
      ) : (
        <ul className={styles.ticks}>
          {visible.map((programme) => {
            const before = saved.get(programme.id)
            const running = before?.activities_count ?? 0
            const notes = [
              before?.assignment && SOURCE_LABEL[before.assignment.source],
              running > 0 && plural(running, 'activity', 'activities'),
            ].filter(Boolean)

            return (
              <li key={programme.id}>
                <Checkbox
                  label={programme.name}
                  checked={selected.has(programme.id)}
                  onChange={() => toggle(programme.id)}
                />
                {programme.is_central === false && <Badge variant="info">Their own</Badge>}
                {notes.length > 0 && <small>{notes.join(', ')}</small>}
              </li>
            )
          })}
        </ul>
      )}

      <div className={styles.save}>
        <Button disabled={!dirty} loading={save.isPending} onClick={submit}>
          Save changes
        </Button>
        <Button
          variant="tertiary"
          disabled={!dirty || save.isPending}
          onClick={() => {
            setBlocking([])
            setDraft(null)
          }}
        >
          Discard
        </Button>
        {dirty && (
          <span className={styles.note} role="status">
            {[added > 0 && `${added} to add`, removed > 0 && `${removed} to remove`].filter(Boolean).join(', ')}
          </span>
        )}
      </div>
    </Panel>
  )
}
