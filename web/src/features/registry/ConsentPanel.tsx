import { useState } from 'react'
import { Badge } from '@/components/Badge/Badge'
import type { BadgeVariant } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { Panel } from '@/components/Console'
import { TextareaField } from '@/components/Field/TextareaField'
import { TextField } from '@/components/Field/TextField'
import { Modal } from '@/components/Modal/Modal'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime } from '@/lib/utils/datetime'
import { ApiError } from '@/types/api'
import { useRecordConsent } from './hooks'
import type { Beneficiary, ConsentStatus } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

/** "Not recorded" is its own answer: nobody has asked, which is not a refusal and never counts as a yes. */
const CONSENT: Record<ConsentStatus, { label: string; variant: BadgeVariant; note: string }> = {
  granted: {
    label: 'Given',
    variant: 'success',
    note: 'This record can be shared with an agency you have accepted',
  },
  withdrawn: { label: 'Withdrawn', variant: 'warning', note: 'Other agencies cannot open this record' },
  unknown: { label: 'Not recorded', variant: 'neutral', note: 'Other agencies cannot open this record until consent is given' },
}

/**
 * Whether this person agreed to their record being shared (NFR-PRV-01). The owner records it,
 * with how it was obtained, because that is what a privacy review asks for; everyone else can
 * read it, because it decides what they may do.
 */
export function ConsentPanel({ beneficiary }: { beneficiary: Beneficiary }) {
  const { user } = useAuth()
  const record = useRecordConsent()
  const [target, setTarget] = useState<'granted' | 'withdrawn' | null>(null)
  const [basis, setBasis] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const { label, variant, note: meaning } = CONSENT[beneficiary.sharing_consent ?? 'unknown'] ?? CONSENT.unknown
  const given = beneficiary.sharing_consent === 'granted'
  const isOwner = user?.mda?.id != null && user.mda.id === beneficiary.owner_mda_id
  const giving = target === 'granted'

  function open(next: 'granted' | 'withdrawn') {
    setError(null)
    setBasis('')
    setNote('')
    setTarget(next)
  }

  async function submit() {
    if (!target) return
    // Withdrawing never needs a reason.
    if (giving && basis.trim() === '') return setError('Say how consent was given')
    setError(null)
    try {
      await record.mutateAsync({
        id: beneficiary.id,
        input: { status: target, basis: basis.trim() || undefined, note: note.trim() || undefined },
      })
      setTarget(null)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not save this. Please try again')
    }
  }

  return (
    <Panel title="Consent to share" aside={<Badge variant={variant}>{label}</Badge>}>
      <div className={styles.stack}>
        <p>{meaning}</p>
        {beneficiary.sharing_consent_at && (
          <p className={styles.note}>Recorded {formatDateTime(beneficiary.sharing_consent_at)}</p>
        )}
        {isOwner && (
          <div>
            <Button size="sm" variant="tertiary" onClick={() => open(given ? 'withdrawn' : 'granted')}>
              {given ? 'Withdraw consent' : 'Record consent'}
            </Button>
          </div>
        )}
      </div>

      <Modal
        open={target !== null}
        onClose={() => setTarget(null)}
        title={giving ? 'Record consent' : 'Withdraw consent?'}
        footer={
          <>
            <Button variant="tertiary" onClick={() => setTarget(null)} disabled={record.isPending}>
              Cancel
            </Button>
            <Button variant={giving ? 'primary' : 'danger'} onClick={() => void submit()} loading={record.isPending}>
              {giving ? 'Record consent' : 'Withdraw consent'}
            </Button>
          </>
        }
      >
        <div className={layout.form}>
          {!giving && <p>Other agencies lose access to this record straight away</p>}
          {error && (
            <p className={layout.alert} role="alert">
              {error}
            </p>
          )}
          {giving && (
            <TextField
              label="How was consent given?"
              required
              value={basis}
              onChange={(event) => setBasis(event.target.value)}
              helper="For example, signed enrolment form"
            />
          )}
          <TextareaField label="Note (optional)" rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </div>
      </Modal>
    </Panel>
  )
}
