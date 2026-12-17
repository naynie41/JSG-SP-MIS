import { useState } from 'react'
import { KeyRound, Plus } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Muted, NoAccess, PageActions, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { GrantFormModal } from './GrantFormModal'
import { useGrants, useRevokeGrant } from './hooks'
import type { AccessGrant } from './types'

/**
 * Three states, not two. A revoked grant is kept for the audit trail (NFR-PRV-01), so one
 * that is not active may have been withdrawn or have run out, and those are different facts.
 */
function GrantState({ grant }: { grant: AccessGrant }) {
  if (grant.active) return <Badge variant="success">Active</Badge>
  if (!grant.revoked_at) return <Badge variant="neutral">Expired</Badge>

  const who = [grant.revoked_by && `by ${grant.revoked_by}`, `on ${formatDay(grant.revoked_at)}`]
  return (
    <TwoLine
      main={<Badge variant="warning">Revoked</Badge>}
      sub={[who.filter(Boolean).join(' '), grant.revocation_reason].filter(Boolean).join(': ')}
    />
  )
}

/**
 * Who may read another MDA's records, why, and until when (FR-UAM-03, FR-DSH-01). Not the
 * same as a request to serve, which opens one person's record.
 */
export function GrantsPanel() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('mda-access.view')
  const canGrant = hasPermission('mda-access.create')
  const canRevoke = hasPermission('mda-access.edit')

  const { data: grants, isLoading, refetch } = useGrants(canView)
  const revoke = useRevokeGrant()
  const [granting, setGranting] = useState(false)
  const [revoking, setRevoking] = useState<AccessGrant | null>(null)

  if (!canView) return <NoAccess>You do not have permission to view access to other MDAs</NoAccess>
  if (!isLoading && !grants) return <LoadError what="access to other MDAs" onRetry={() => void refetch()} />

  const grant = canGrant && (
    <Button leftIcon={Plus} onClick={() => setGranting(true)}>
      Grant access
    </Button>
  )

  const columns: Column<AccessGrant>[] = [
    { key: 'user', header: 'User', render: (g) => <TwoLine main={g.user?.name ?? 'Deleted account'} sub={g.user?.email} /> },
    { key: 'mda', header: 'Can read', render: (g) => g.mda?.name ?? <Muted>Not available</Muted> },
    { key: 'reason', header: 'Reason', render: (g) => g.reason ?? <Muted>None given</Muted> },
    {
      key: 'granted',
      header: 'Granted',
      render: (g) => <TwoLine main={formatDay(g.granted_at)} sub={g.granted_by && `by ${g.granted_by}`} />,
    },
    { key: 'expires', header: 'Ends', render: (g) => (g.expires_at ? formatDay(g.expires_at) : <Muted>No end date</Muted>) },
    { key: 'status', header: 'Status', render: (g) => <GrantState grant={g} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (g) =>
        canRevoke &&
        g.active && (
          <Button size="sm" variant="tertiary" onClick={() => setRevoking(g)}>
            Revoke
          </Button>
        ),
    },
  ]

  return (
    <>
      <PageActions>{grant}</PageActions>
      <ListTable
        caption="Access to other MDAs"
        columns={columns}
        rows={grants ?? []}
        getRowId={(g) => g.id}
        loading={isLoading}
        empty={<Blank icon={KeyRound} title="No one can read another MDA's records" action={grant} />}
      />

      {granting && <GrantFormModal open onClose={() => setGranting(false)} />}
      <ConfirmDialog
        open={revoking !== null}
        danger
        title="Revoke this access?"
        confirmLabel="Revoke"
        loading={revoke.isPending}
        onCancel={() => setRevoking(null)}
        onConfirm={() => revoking && revoke.mutate(revoking.id, { onSettled: () => setRevoking(null) })}
      >
        <strong>{revoking?.user?.name ?? 'This account'}</strong> will no longer see records from{' '}
        <strong>{revoking?.mda?.name ?? 'the other MDA'}</strong>. This takes effect at once.
      </ConfirmDialog>
    </>
  )
}
