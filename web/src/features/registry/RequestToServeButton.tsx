import { useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { TextareaField } from '@/components/Field/TextareaField'
import { Modal } from '@/components/Modal/Modal'
import { ApiError } from '@/types/api'
import { useRaiseServiceRequest } from './hooks'
import layout from '@/features/shared/formLayout.module.css'

/**
 * Ask the agency that owns a person's record for permission to serve them (FR-DUP-05,
 * FR-OWN-03). The record never changes hands.
 */
export function RequestToServeButton({ beneficiaryId }: { beneficiaryId: string }) {
  const raise = useRaiseServiceRequest()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')

  async function submit() {
    try {
      await raise.mutateAsync({ beneficiary_id: beneficiaryId, reason: reason.trim() || undefined })
      setOpen(false)
      setReason('')
    } catch {
      // Shown in the dialog from the mutation's own error.
    }
  }

  return (
    <>
      <Button leftIcon={Send} onClick={() => setOpen(true)}>
        Ask to serve
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Ask to serve this person?"
        footer={
          <>
            <Button variant="tertiary" onClick={() => setOpen(false)} disabled={raise.isPending}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} loading={raise.isPending}>
              Send request
            </Button>
          </>
        }
      >
        <div className={layout.form}>
          <p>The agency that owns the record must agree first, and keeps the record</p>
          {raise.isError && (
            <p className={layout.alert} role="alert">
              {raise.error instanceof ApiError ? raise.error.message : 'Could not send the request. Please try again'}
            </p>
          )}
          <TextareaField
            label="Reason (optional)"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            helper="They will see this"
          />
        </div>
      </Modal>
    </>
  )
}
