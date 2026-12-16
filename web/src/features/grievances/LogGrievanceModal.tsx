import { useState } from 'react'
import { Button } from '@/components/Button/Button'
import { SelectField } from '@/components/Field/SelectField'
import { TextareaField } from '@/components/Field/TextareaField'
import { Modal } from '@/components/Modal/Modal'
import { PersonField } from '@/features/registry/PersonField'
import type { Beneficiary } from '@/features/registry/types'
import { ApiError } from '@/types/api'
import { GRIEVANCE_CATEGORY_OPTIONS, GRIEVANCE_CHANNEL_OPTIONS } from './constants'
import { useLogGrievance } from './hooks'
import type { Grievance, GrievanceCategory, GrievanceChannel } from './types'
import layout from '@/features/shared/formLayout.module.css'

export interface LogGrievanceModalProps {
  open: boolean
  onClose: () => void
  onLogged?: (grievance: Grievance) => void
}

/**
 * Staff log a grievance for someone (FR-GRM-01). The person is optional: a general one is
 * valid. Mount it when it opens: the fields start empty each time.
 */
export function LogGrievanceModal({ open, onClose, onLogged }: LogGrievanceModalProps) {
  const [category, setCategory] = useState<GrievanceCategory>('payment')
  const [channel, setChannel] = useState<GrievanceChannel>('walk_in')
  const [beneficiary, setBeneficiary] = useState<Beneficiary | null>(null)
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const log = useLogGrievance()

  async function submit() {
    if (description.trim() === '') return setError('Say what happened')
    setError(null)
    try {
      const grievance = await log.mutateAsync({
        category,
        channel,
        beneficiary_id: beneficiary?.id,
        description: description.trim(),
      })
      onLogged?.(grievance)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not save the grievance. Please try again')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log grievance"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose} disabled={log.isPending}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={log.isPending}>
            Save grievance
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
        <div className={layout.grid2}>
          <SelectField
            label="Category"
            required
            options={GRIEVANCE_CATEGORY_OPTIONS}
            value={category}
            onChange={(event) => setCategory(event.target.value as GrievanceCategory)}
          />
          <SelectField
            label="Received by"
            required
            options={GRIEVANCE_CHANNEL_OPTIONS}
            value={channel}
            onChange={(event) => setChannel(event.target.value as GrievanceChannel)}
          />
        </div>
        <PersonField label="Person (optional)" value={beneficiary} onChange={setBeneficiary} />
        <TextareaField
          label="What happened"
          required
          rows={4}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          helper="Leave out NIN, BVN and phone numbers"
        />
      </div>
    </Modal>
  )
}
