import { useState } from 'react'
import { Button } from '@/components/Button/Button'
import { RadioGroup } from '@/components/Field/RadioGroup'
import { TextareaField } from '@/components/Field/TextareaField'
import { ApiError } from '@/types/api'
import { useResolveRow } from './hooks'
import type { ImportRow, ImportRowResolution } from './types'
import formStyles from '@/features/shared/formLayout.module.css'
import styles from './match.module.css'

interface ResolveRowControlsProps {
  batchId: string
  row: ImportRow
  canResolve: boolean
  /** Called after a decision saves: the queue advances, the dialog closes. */
  onResolved?: () => void
}

/**
 * Decide one flagged row (FR-DUP-05/09). Two rules decide what is offered, and this is the
 * only place they are written on the client.
 *
 * - Band: "different person" is a judgement, so only a possible match offers it. An exact
 *   match is already settled, and the server refuses a new record for it.
 * - Ownership: a match on your own record records a delivery and needs nobody's approval; a
 *   match on another agency's record asks them first. They are never shown as one choice.
 */
export function ResolveRowControls({ batchId, row, canResolve, onResolved }: ResolveRowControlsProps) {
  const resolve = useResolveRow(batchId)
  const matches = row.match.candidates.filter((c) => c.type === 'registry' && c.reveal?.id)
  const yours = matches.filter((c) => c.owned_by_you)
  const others = matches.filter((c) => !c.owned_by_you)
  const exact = row.match.band === 'exact'

  // A possible match starts with nothing chosen: the same-person call is the officer's.
  const initial = row.resolution ?? (!exact ? null : yours.length > 0 ? 'own' : others.length > 0 ? 'link' : 'skip')
  const targetsFor = (choice: ImportRowResolution | null) => (choice === 'own' ? yours : choice === 'link' ? others : [])

  const [resolution, setResolution] = useState<ImportRowResolution | null>(initial)
  const [target, setTarget] = useState(row.resolved_beneficiary_id ?? targetsFor(initial)[0]?.reveal?.id ?? '')
  const [note, setNote] = useState(row.resolution_note ?? '')
  const [error, setError] = useState<string | null>(null)

  if (!canResolve) return <p className={styles.quiet}>You do not have permission to decide this</p>

  const targets = targetsFor(resolution)
  const owner = targets.find((c) => c.reveal?.id === target)?.reveal?.owner_mda?.name ?? 'The agency that owns the record'
  const same = exact ? '' : 'Same person. '

  const hint: Record<ImportRowResolution, string> = {
    own: 'Adds a delivery to the record you already have. No one needs to approve it',
    link: `${owner} must agree first, and keeps the record`,
    new: '',
    skip: 'Nothing is saved from this row',
  }

  async function save() {
    if (!resolution) return
    if (resolution === 'new' && note.trim() === '') return setError('Give a reason')
    setError(null)
    try {
      await resolve.mutateAsync({
        rowNumber: row.row_number,
        input: {
          resolution,
          note: resolution === 'new' ? note.trim() : undefined,
          beneficiary_id: targets.length > 0 ? target : undefined,
        },
      })
      onResolved?.()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not save the decision. Please try again')
    }
  }

  return (
    <div className={styles.decision}>
      {error && (
        <p className={formStyles.alert} role="alert">
          {error}
        </p>
      )}

      <RadioGroup
        label={exact ? 'What do you want to do?' : 'Your decision'}
        name={`resolution-${row.row_number}`}
        options={[
          ...(yours.length > 0 ? [{ value: 'own', label: `${same}Already yours, record the delivery` }] : []),
          ...(others.length > 0 ? [{ value: 'link', label: `${same}Ask to serve them` }] : []),
          ...(!exact ? [{ value: 'new', label: 'Different person. Register them' }] : []),
          { value: 'skip', label: 'Discard this row' },
        ]}
        value={resolution ?? ''}
        onChange={(value) => {
          const next = value as ImportRowResolution
          setResolution(next)
          // Each choice has its own records; one carried over would be refused.
          setTarget(targetsFor(next)[0]?.reveal?.id ?? '')
        }}
        helper={resolution ? hint[resolution] || undefined : undefined}
      />

      {resolution === 'new' && (
        <TextareaField
          label="Reason"
          required
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      )}

      {targets.length > 1 && (
        <RadioGroup
          label="Which record?"
          name={`target-${row.row_number}`}
          value={target}
          onChange={setTarget}
          options={targets.map(({ reveal }) => ({
            value: reveal!.id!,
            label: resolution === 'own' ? reveal!.full_name : `${reveal!.full_name}, ${reveal!.owner_mda?.name ?? 'owner not available'}`,
          }))}
        />
      )}

      <Button onClick={() => void save()} loading={resolve.isPending} disabled={!resolution}>
        Save decision
      </Button>
    </div>
  )
}
