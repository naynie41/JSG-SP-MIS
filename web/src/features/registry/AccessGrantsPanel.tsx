import { useState } from 'react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, Panel, TwoLine } from '@/components/Console'
import { TextareaField } from '@/components/Field/TextareaField'
import { Modal } from '@/components/Modal/Modal'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { ApiError } from '@/types/api'
import { useRevokeGrant, useServiceGrants } from './hooks'
import type { Beneficiary, ServiceGrant } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

/**
 * Which other agencies can open this record, and the way to stop them (FR-OWN-07).
 *
 * Only the owner and state oversight see it: the list would tell a serving agency who else
 * holds access. Access that has ended stays listed, because the owner also answers for who
 * could read the record before.
 */
export function AccessGrantsPanel({ beneficiary }: { beneficiary: Beneficiary }) {
  const { user, hasPermission } = useAuth()
  const isOwner = user?.mda?.id != null && user.mda.id === beneficiary.owner_mda_id
  const canView = hasPermission('beneficiary.view') && (isOwner || hasPermission('cross-mda.view'))
  const canRevoke = (isOwner && hasPermission('beneficiary.approve')) || hasPermission('mda-access.edit')

  const { data: grants, isLoading, refetch } = useServiceGrants(beneficiary.id, canView)
  const revoke = useRevokeGrant(beneficiary.id)
  const [target, setTarget] = useState<ServiceGrant | null>(null)
  const [reason, setReason] = useState('')

  if (!canView) return null
  if (!isLoading && !grants) return <LoadError what="who can see this record" onRetry={() => void refetch()} />

  function open(grant: ServiceGrant) {
    revoke.reset()
    setReason('')
    setTarget(grant)
  }

  const name = target?.mda?.name ?? 'this agency'

  return (
    <Panel title="Other agencies with access">
      {isLoading ? (
        <Loading label="Loading access" />
      ) : grants!.length === 0 ? (
        <p className={styles.note}>No other agency can see this record</p>
      ) : (
        <ul className={styles.rows}>
          {grants!.map((grant) => (
            <li key={grant.id} className={styles.line}>
              <TwoLine
                main={grant.mda?.name ?? 'Agency not available'}
                sub={
                  grant.active
                    ? `Since ${formatDay(grant.granted_at)}`
                    : [
                        `Ended ${formatDay(grant.revoked_at)}${grant.revoked_by ? ` by ${grant.revoked_by}` : ''}`,
                        grant.revocation_reason,
                      ]
                        .filter(Boolean)
                        .join('. ')
                }
              />
              {grant.active && canRevoke && (
                <Button
                  size="sm"
                  variant="tertiary"
                  aria-label={`End access for ${grant.mda?.name ?? 'this agency'}`}
                  onClick={() => open(grant)}
                >
                  End access
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {target && (
        <Modal
          open
          onClose={() => setTarget(null)}
          title={`End access for ${name}?`}
          footer={
            <>
              <Button variant="tertiary" onClick={() => setTarget(null)} disabled={revoke.isPending}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={revoke.isPending}
                onClick={() =>
                  revoke.mutate(
                    { grantId: target.id, reason: reason.trim() || undefined },
                    { onSuccess: () => setTarget(null) },
                  )
                }
              >
                End access
              </Button>
            </>
          }
        >
          <div className={layout.form}>
            {revoke.isError && (
              <p className={layout.alert} role="alert">
                {revoke.error instanceof ApiError ? revoke.error.message : 'Could not end the access. Please try again'}
              </p>
            )}
            <p>They can no longer see this record or deliver to this person. Deliveries already recorded stay.</p>
            <TextareaField
              label="Reason (optional)"
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        </Modal>
      )}
    </Panel>
  )
}
