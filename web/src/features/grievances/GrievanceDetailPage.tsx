import { useState } from 'react'
import { Check, Play, UserPlus, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, Panel } from '@/components/Console'
import { SelectField } from '@/components/Field/SelectField'
import { DetailPage, Facts, Steps } from '@/features/console/Detail'
import { RecordActions } from '@/features/console/RecordActions'
import type { RecordAction } from '@/features/console/RecordActions'
import { useBack } from '@/features/console/useBack'
import { useUsers } from '@/features/users/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime } from '@/lib/utils/datetime'
import { ApiError } from '@/types/api'
import { GRIEVANCE_CATEGORY_LABELS, GRIEVANCE_CHANNEL_LABELS } from './constants'
import { GrievanceSla, GrievanceStatusBadge } from './GrievanceDeskPage'
import { useAssignGrievance, useGrievance, useGrievanceAction } from './hooks'
import type { Grievance, GrievanceAction } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

/** What the handling organisation may do at this stage. The server enforces the same steps. */
function actionsFor(status: Grievance['status']): RecordAction<GrievanceAction>[] {
  if (status === 'closed') return []
  const actions: RecordAction<GrievanceAction>[] = [
    {
      key: 'close',
      label: 'Close',
      icon: X,
      variant: 'tertiary',
      ask: { title: 'Close this grievance?', label: 'Note (optional)' },
    },
  ]
  if (status === 'assigned') actions.push({ key: 'start', label: 'Start work', icon: Play, variant: 'secondary' })
  if (status === 'assigned' || status === 'in_progress') {
    actions.push({
      key: 'resolve',
      label: 'Resolve',
      icon: Check,
      variant: 'primary',
      ask: { title: 'Resolve this grievance', label: 'How was it resolved?', required: true },
    })
  }
  return actions
}

function AssignPanel({ grievance }: { grievance: Grievance }) {
  const users = useUsers()
  const assign = useAssignGrievance(grievance.id)
  const [chosen, setChosen] = useState('')
  const team = (users.data ?? []).filter((user) => user.mda?.id === grievance.handling_mda_id)

  return (
    <Panel title={grievance.assignee_user_id ? 'Assign to someone else' : 'Assign'}>
      <div className={styles.form}>
        {assign.isError && (
          <p className={layout.alert} role="alert">
            {assign.error instanceof ApiError ? assign.error.message : 'Could not assign this. Please try again'}
          </p>
        )}
        <SelectField
          label="Team member"
          placeholder={users.isLoading ? 'Loading' : 'Choose a person'}
          options={team.map((user) => ({ value: user.id, label: user.name }))}
          value={chosen}
          onChange={(event) => setChosen(event.target.value)}
        />
        <Button
          variant="secondary"
          leftIcon={UserPlus}
          disabled={!chosen}
          loading={assign.isPending}
          onClick={() => assign.mutate(chosen, { onSuccess: () => setChosen('') })}
        >
          Assign
        </Button>
      </div>
    </Panel>
  )
}

export function GrievanceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user, hasPermission } = useAuth()
  const back = useBack(
    { label: 'Grievances', to: '/mda/service-delivery?tab=grievances' },
    { label: 'Grievances', to: '/grievances' },
  )
  const { data: grievance, isLoading, refetch } = useGrievance(id)
  const act = useGrievanceAction(id ?? '')

  if (isLoading) return <Loading label="Loading grievance" />
  if (!grievance) return <LoadError what="this grievance" onRetry={() => void refetch()} />

  const handles = hasPermission('grievance.edit') && user?.mda?.id === grievance.handling_mda_id
  const actions = handles ? actionsFor(grievance.status) : []
  const { timeline } = grievance

  const steps = [
    { label: 'Logged', at: timeline.created_at },
    { label: 'Assigned', at: timeline.assigned_at, note: grievance.assignee_name },
    { label: 'Work started', at: timeline.started_at },
    { label: 'Resolved', at: timeline.resolved_at, note: grievance.resolution_notes },
    { label: 'Closed', at: timeline.closed_at, note: timeline.resolved_at ? undefined : grievance.resolution_notes },
  ]

  return (
    <DetailPage
      title={GRIEVANCE_CATEGORY_LABELS[grievance.category]}
      back={back}
      badges={
        <>
          <GrievanceStatusBadge status={grievance.status} />
          <GrievanceSla grievance={grievance} />
        </>
      }
      actions={
        actions.length > 0 && (
          <RecordActions
            actions={actions}
            onRun={(action, words) => act.mutateAsync({ action, input: words ? { resolution_notes: words } : {} })}
          />
        )
      }
    >
      <div className={styles.grid}>
        <div className={styles.stack}>
          <Panel title="What was reported">
            <p className={styles.prose}>{grievance.description}</p>
          </Panel>
          <Panel title="Details">
            <Facts
              items={[
                {
                  label: 'Person',
                  value: !grievance.beneficiary_id ? (
                    'No one named'
                  ) : hasPermission('beneficiary.view') && grievance.beneficiary_name ? (
                    <Link to={`/beneficiaries/${grievance.beneficiary_id}`} className={styles.link}>
                      {grievance.beneficiary_name}
                    </Link>
                  ) : (
                    (grievance.beneficiary_name ?? 'Name not available')
                  ),
                },
                { label: 'Received by', value: GRIEVANCE_CHANNEL_LABELS[grievance.channel] },
                {
                  label: 'Assigned to',
                  value: grievance.assignee_user_id ? (grievance.assignee_name ?? 'Name not available') : 'No one yet',
                },
              ]}
            />
          </Panel>
        </div>
        <div className={styles.stack}>
          {handles && grievance.status !== 'resolved' && grievance.status !== 'closed' && <AssignPanel grievance={grievance} />}
          <Panel title="History">
            <Steps items={steps.filter(({ at }) => at).map((step) => ({ ...step, at: formatDateTime(step.at) }))} />
          </Panel>
        </div>
      </div>
    </DetailPage>
  )
}
