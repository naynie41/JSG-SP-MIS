import { useState } from 'react'
import { Button } from '@/components/Button/Button'
import { SelectField } from '@/components/Field/SelectField'
import { TextareaField } from '@/components/Field/TextareaField'
import { TextField } from '@/components/Field/TextField'
import { Modal } from '@/components/Modal/Modal'
import { useMdas } from '@/features/mdas/hooks'
import { PersonField } from '@/features/registry/PersonField'
import type { Beneficiary } from '@/features/registry/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { ApiError } from '@/types/api'
import { REFERRAL_NEED_OPTIONS } from './constants'
import { useCreateReferral } from './hooks'
import type { Referral } from './types'
import layout from '@/features/shared/formLayout.module.css'

export interface RaiseReferralModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (referral: Referral) => void
  /** Already chosen, when opened from that person's record. */
  person?: Beneficiary
}

/**
 * Ask another organisation to serve someone (FR-REF-01). The record stays with its owner.
 * Mount it when it opens: the fields start empty each time.
 */
export function RaiseReferralModal({ open, onClose, onCreated, person }: RaiseReferralModalProps) {
  const { user } = useAuth()
  const [beneficiary, setBeneficiary] = useState<Beneficiary | null>(person ?? null)
  const [toMda, setToMda] = useState('')
  const [need, setNeed] = useState('')
  const [customNeed, setCustomNeed] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  const mdas = useMdas(open)
  const create = useCreateReferral()
  const others = (mdas.data ?? []).filter((mda) => mda.id !== user?.mda?.id && mda.status === 'active')

  async function submit() {
    const resolvedNeed = need === 'Other' ? customNeed.trim() : need
    if (!beneficiary) return setError('Choose the person')
    if (!toMda) return setError('Choose who to send them to')
    if (resolvedNeed === '') return setError('Say what they need')
    setError(null)
    try {
      const referral = await create.mutateAsync({
        beneficiary_id: beneficiary.id,
        to_mda_id: toMda,
        need: resolvedNeed,
        notes: notes.trim() || undefined,
      })
      onCreated?.(referral)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not send the referral. Please try again')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New referral"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={create.isPending}>
            Send referral
          </Button>
        </>
      }
    >
      <div className={layout.form}>
        {error && (
          <p className={layout.alert} role="alert">
            {error}
          </p>
        )}
        <PersonField label="Person" required value={beneficiary} onChange={setBeneficiary} />
        <SelectField
          label="Send to"
          required
          placeholder={mdas.isLoading ? 'Loading' : 'Choose an agency'}
          options={others.map((mda) => ({ value: mda.id, label: mda.name }))}
          value={toMda}
          onChange={(event) => setToMda(event.target.value)}
          error={mdas.isError ? 'The list could not be loaded. Close this and try again' : undefined}
        />
        <SelectField
          label="Need"
          required
          placeholder="Choose a need"
          options={REFERRAL_NEED_OPTIONS}
          value={need}
          onChange={(event) => setNeed(event.target.value)}
        />
        {need === 'Other' && (
          <TextField
            label="Describe the need"
            required
            value={customNeed}
            onChange={(event) => setCustomNeed(event.target.value)}
          />
        )}
        <TextareaField
          label="Notes (optional)"
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          helper="The other agency reads this. Leave out NIN, BVN and phone numbers"
        />
      </div>
    </Modal>
  )
}
