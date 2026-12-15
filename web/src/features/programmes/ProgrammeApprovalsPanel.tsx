import { useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { BlankPanel, LoadError, Loading, NoAccess } from '@/components/Console'
import { TextareaField } from '@/components/Field/TextareaField'
import { Modal } from '@/components/Modal/Modal'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { useProgrammeDecision, useProgrammes } from './hooks'
import type { Programme } from './types'
import styles from './programmes.module.css'

/**
 * Programmes MDAs have created for themselves and are waiting on (Decisions §10, revised).
 *
 * Until one is decided, the MDA that submitted it can do nothing with it, so each says who
 * is waiting and since when. Sending one back requires a reason: it is all the MDA has to
 * work from, and the server refuses a rejection without one.
 */
export function ProgrammeApprovalsPanel() {
  const { hasPermission } = useAuth()
  const canDecide = hasPermission('programme.approve')
  const [rejecting, setRejecting] = useState<Programme | null>(null)
  const [reason, setReason] = useState('')
  const decide = useProgrammeDecision()

  const { data, isLoading, refetch } = useProgrammes({ approval: 'pending', per_page: 100 }, canDecide)

  if (!canDecide) return <NoAccess>You do not have permission to approve programmes.</NoAccess>
  if (isLoading) return <Loading label="Loading approvals" />
  if (!data) return <LoadError what="approvals" onRetry={() => void refetch()} />
  if (data.items.length === 0) return <BlankPanel icon={Check} title="Nothing to approve" />

  const sendBack = async () => {
    if (rejecting === null || reason.trim() === '') return
    await decide.mutateAsync({ id: rejecting.id, action: 'reject', note: reason.trim() })
    setRejecting(null)
  }

  return (
    <>
      <ul className={styles.queue}>
        {data.items.map((programme) => (
          <li key={programme.id} className={styles.queueItem}>
            <div>
              <h2>{programme.name}</h2>
              <p className={styles.note}>
                {[
                  programme.owner_mda?.name,
                  programme.type === 'household' ? 'For households' : 'For individuals',
                  programme.submitted_at && `Sent ${formatDay(programme.submitted_at)}`,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              {programme.objective && <p>{programme.objective}</p>}
            </div>
            <div className={styles.decisionActions}>
              <Button
                variant="tertiary"
                onClick={() => {
                  setRejecting(programme)
                  setReason('')
                }}
              >
                Send back
              </Button>
              <Button
                loading={decide.isPending && decide.variables?.id === programme.id}
                onClick={() => decide.mutate({ id: programme.id, action: 'approve' })}
              >
                Approve
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Modal
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title={`Send back “${rejecting?.name ?? ''}”`}
        footer={
          <>
            <Button variant="tertiary" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button onClick={sendBack} loading={decide.isPending} disabled={reason.trim() === ''}>
              Send back
            </Button>
          </>
        }
      >
        <TextareaField
          label="Why it is being sent back"
          required
          rows={4}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Modal>
    </>
  )
}
