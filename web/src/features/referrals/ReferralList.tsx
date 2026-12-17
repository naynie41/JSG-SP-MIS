import { useState } from 'react'
import { Plus, Split } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import {
  Blank,
  FilterSelect,
  ListTable,
  LoadError,
  Muted,
  PageActions,
  Segmented,
  TwoLine,
} from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { REFERRAL_STATUS_LABELS } from './constants'
import { RaiseReferralModal } from './RaiseReferralModal'
import { useReferrals } from './hooks'
import type { Referral, ReferralDirection } from './types'

const PER_PAGE = 25
const STATUSES = Object.entries(REFERRAL_STATUS_LABELS).map(([value, label]) => ({ value, label }))

export function StatusBadge({ status }: { status: Referral['status'] }) {
  return <Badge variant={statusVariant(`referral.${status}`)}>{REFERRAL_STATUS_LABELS[status]}</Badge>
}

/** Whether the other side has kept to time (FR-REF-04). */
export function SlaIndicator({ referral }: { referral: Pick<Referral, 'sla_breached_at' | 'escalation_level' | 'status'> }) {
  if (referral.sla_breached_at !== null || referral.escalation_level > 0) return <Badge variant="danger">Overdue</Badge>
  return <Muted>{['completed', 'closed', 'rejected'].includes(referral.status) ? 'Finished' : 'On time'}</Muted>
}

/** Whether the referral cannot move until this side does something. */
const waitsOnReader = (referral: Referral, direction: ReferralDirection) =>
  direction === 'incoming' ? referral.status === 'created' : referral.status === 'more_info_requested'

/** Referrals to and from the reader's organisation, or between all of them for a reader without one. */
export function ReferralList({ startNew = false, waiting }: { startNew?: boolean; waiting?: number }) {
  const navigate = useNavigate()
  const { hasPermission, user } = useAuth()
  // Without an organisation there is no "to you": the server would match nothing.
  const acrossMdas = !user?.mda
  const canCreate = hasPermission('referral.create')
  const [direction, setDirection] = useState<ReferralDirection>('incoming')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(startNew && canCreate)

  const { data, isLoading, refetch } = useReferrals({
    direction: acrossMdas ? undefined : direction,
    status: status || undefined,
    page,
  })
  const received = direction === 'incoming'

  const newReferral = canCreate && (
    <Button leftIcon={Plus} onClick={() => setCreating(true)}>
      New referral
    </Button>
  )

  const columns: Column<Referral>[] = [
    {
      key: 'person',
      header: 'Person',
      render: (r) => <TwoLine main={r.beneficiary_name ?? 'Name not available'} sub={r.need} />,
    },
    ...(acrossMdas || received
      ? [{ key: 'from', header: 'Sent by', render: (r: Referral) => r.from_mda?.name ?? <Muted>Not available</Muted> }]
      : []),
    ...(acrossMdas || !received
      ? [{ key: 'to', header: 'Sent to', render: (r: Referral) => r.to_mda?.name ?? <Muted>Not available</Muted> }]
      : []),
    { key: 'sent', header: 'Sent', render: (r) => formatDay(r.timeline.created_at) },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'due', header: 'Due', render: (r) => <SlaIndicator referral={r} /> },
    {
      key: 'open',
      header: '',
      align: 'right',
      render: (r) => {
        const answer = !acrossMdas && waitsOnReader(r, direction)
        const text = answer ? 'Answer' : 'Open'
        return (
          <Button
            size="sm"
            variant={answer ? 'secondary' : 'tertiary'}
            aria-label={`${text} the referral of ${r.beneficiary_name ?? 'this person'}`}
            onClick={() => navigate(`/referrals/${r.id}`)}
          >
            {text}
          </Button>
        )
      },
    },
  ]

  return (
    <>
      <PageActions>{newReferral}</PageActions>
      {!acrossMdas && (
        <Segmented
          label="Direction"
          value={direction}
          onChange={(value) => {
            setDirection(value)
            setPage(1)
          }}
          options={[
            { value: 'incoming', label: 'To you', count: waiting },
            { value: 'outgoing', label: 'From you' },
          ]}
        />
      )}

      {!isLoading && !data ? (
        <LoadError what="referrals" onRetry={() => void refetch()} />
      ) : (
        <ListTable
          caption={acrossMdas ? 'Referrals' : received ? 'Referrals to you' : 'Referrals from you'}
          columns={columns}
          rows={data?.items ?? []}
          getRowId={(r) => r.id}
          loading={isLoading}
          toolbar={
            <FilterSelect
              label="All statuses"
              options={STATUSES}
              value={status}
              onChange={(value) => {
                setStatus(value)
                setPage(1)
              }}
            />
          }
          server={{
            page,
            perPage: data?.pagination?.per_page ?? PER_PAGE,
            total: data?.pagination?.total ?? data?.items.length ?? 0,
            onPage: setPage,
            onClear: status ? () => setStatus('') : undefined,
          }}
          empty={
            <Blank
              icon={Split}
              title={
                acrossMdas
                  ? 'No referrals yet'
                  : received
                    ? 'No one has been referred to you'
                    : 'You have not referred anyone yet'
              }
              action={!received && newReferral}
            />
          }
        />
      )}

      {creating && (
        <RaiseReferralModal
          open
          onClose={() => setCreating(false)}
          onCreated={(referral) => navigate(`/referrals/${referral.id}`)}
        />
      )}
    </>
  )
}
