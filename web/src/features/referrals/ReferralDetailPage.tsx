import { Check, Info, Play, Reply, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { LoadError, Loading, Muted, Panel } from '@/components/Console'
import { DetailPage, Facts, Steps } from '@/features/console/Detail'
import { RecordActions } from '@/features/console/RecordActions'
import type { RecordAction } from '@/features/console/RecordActions'
import { useBack } from '@/features/console/useBack'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime } from '@/lib/utils/datetime'
import { formatNaira } from '@/lib/utils/money'
import { useReferral, useReferralAction } from './hooks'
import { SlaIndicator, StatusBadge } from './ReferralsPage'
import type { Referral, ReferralAction } from './types'
import styles from '@/features/console/console.module.css'

type Side = 'receiving' | 'sending' | 'neither'

const CLOSE: RecordAction<ReferralAction> = {
  key: 'close',
  label: 'Close',
  icon: X,
  variant: 'tertiary',
  ask: { title: 'Close this referral?', label: 'What happened? (optional)' },
}

/** What this side may do at this stage. The server enforces the same steps. */
function actionsFor(status: Referral['status'], side: Side): RecordAction<ReferralAction>[] {
  if (side === 'sending' && status === 'more_info_requested') {
    return [
      {
        key: 'respond-info',
        label: 'Reply',
        icon: Reply,
        variant: 'primary',
        ask: { title: 'Reply to their question', label: 'Your reply', required: true },
      },
    ]
  }
  if (side !== 'receiving') return []
  if (status === 'created') {
    return [
      {
        key: 'reject',
        label: 'Decline',
        icon: X,
        variant: 'tertiary',
        ask: { title: 'Decline this referral?', label: 'Reason (they will see this)', required: true },
      },
      {
        key: 'request-info',
        label: 'Ask a question',
        icon: Info,
        variant: 'tertiary',
        ask: { title: 'Ask for more information', label: 'What do you need to know?' },
      },
      { key: 'accept', label: 'Accept', icon: Check, variant: 'primary' },
    ]
  }
  if (status === 'accepted') return [CLOSE, { key: 'start', label: 'Start work', icon: Play, variant: 'primary' }]
  if (status === 'in_progress') {
    return [
      CLOSE,
      {
        key: 'complete',
        label: 'Mark as done',
        icon: Check,
        variant: 'primary',
        ask: { title: 'Mark as done', label: 'What did the person receive? (optional)' },
      },
    ]
  }
  return []
}

/** Which field of the request the words go in. */
const payload = (action: ReferralAction, words: string) => {
  if (action === 'reject') return { reason: words }
  if (action === 'request-info' || action === 'respond-info') return { note: words || undefined }
  if (action === 'complete' || action === 'close') return { outcome: words || undefined }
  return {}
}

export function ReferralDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user, hasPermission } = useAuth()
  const back = useBack(
    { label: 'Referrals', to: '/mda/service-delivery?tab=referrals' },
    { label: 'Referrals', to: '/referrals' },
  )
  const { data: referral, isLoading, refetch } = useReferral(id)
  const act = useReferralAction(id ?? '')

  if (isLoading) return <Loading label="Loading referral" />
  if (!referral) return <LoadError what="this referral" onRetry={() => void refetch()} />

  const mine = user?.mda?.id
  const side: Side = mine === referral.to_mda_id ? 'receiving' : mine === referral.from_mda_id ? 'sending' : 'neither'
  const actions = hasPermission('referral.edit') ? actionsFor(referral.status, side) : []
  const { timeline, ledger } = referral
  const finished = referral.status === 'completed' || referral.status === 'closed'

  const steps = [
    { label: 'Sent', at: timeline.created_at, note: referral.notes },
    { label: 'Question asked', at: timeline.info_requested_at, note: referral.info_request },
    { label: 'Replied', at: timeline.info_responded_at, note: referral.info_response },
    { label: 'Accepted', at: timeline.accepted_at },
    { label: 'Declined', at: timeline.rejected_at, note: referral.reason },
    { label: 'Work started', at: timeline.started_at },
    { label: 'Done', at: timeline.completed_at, note: timeline.closed_at ? undefined : referral.outcome },
    { label: 'Closed', at: timeline.closed_at, note: referral.outcome },
  ]

  return (
    <DetailPage
      title={referral.need}
      back={back}
      badges={
        <>
          <StatusBadge status={referral.status} />
          <SlaIndicator referral={referral} />
        </>
      }
      actions={
        actions.length > 0 && (
          <RecordActions
            actions={actions}
            onRun={(action, words) => act.mutateAsync({ action, input: payload(action, words) })}
          />
        )
      }
    >
      <div className={styles.grid}>
        <div className={styles.stack}>
          <Panel title="Details">
            <Facts
              items={[
                {
                  label: 'Person',
                  value: hasPermission('beneficiary.view') ? (
                    <Link to={`/beneficiaries/${referral.beneficiary_id}`} className={styles.link}>
                      {referral.beneficiary_name ?? 'Open the person'}
                    </Link>
                  ) : (
                    (referral.beneficiary_name ?? <Muted>Name not available</Muted>)
                  ),
                },
                { label: 'From', value: referral.from_mda?.name },
                { label: 'To', value: referral.to_mda?.name },
              ]}
            />
          </Panel>
          {ledger && finished && (
            <Panel title="Delivered since it was accepted">
              <Facts
                items={[
                  { label: 'Deliveries', value: ledger.benefit_count.toLocaleString() },
                  { label: 'Value delivered', value: formatNaira(ledger.benefit_value_total) },
                ]}
              />
            </Panel>
          )}
        </div>
        <Panel title="History">
          <Steps items={steps.filter(({ at }) => at).map((step) => ({ ...step, at: formatDateTime(step.at) }))} />
        </Panel>
      </div>
    </DetailPage>
  )
}
