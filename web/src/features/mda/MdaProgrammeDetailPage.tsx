import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { COLOR, Split } from '@/features/console/charts'
import { DetailPage } from '@/features/console/Detail'
import { useDashboard } from '@/features/dashboard/hooks'
import type { ProgrammePerformance } from '@/features/dashboard/types'
import { ActivityFormModal } from '@/features/programmes/ActivityFormModal'
import { ActivityTable } from '@/features/programmes/ActivityTable'
import { useActivities, useProgramme } from '@/features/programmes/hooks'
import { countText } from '@/features/reports/counts'
import { compactNaira } from '@/features/reports/charts/geometry'
import { useAuth } from '@/lib/auth/AuthProvider'
import { ProgrammeBadge } from './MdaProgrammesPage'
import styles from '@/features/console/console.module.css'

const BACK = { label: 'Programmes', to: '/mda/programmes' }

function Progress({ programme, minimum }: { programme: ProgrammePerformance; minimum: number | null }) {
  const { target, reached, budget } = programme
  if (target === 0 && budget.allocated === 0) return null

  return (
    <div className={`${styles.grid} ${styles.above}`}>
      <Panel title="People reached">
        <Split
          title="Target"
          total={target}
          format={(value) => countText(value, minimum)}
          parts={[
            { label: 'reached', value: reached, color: COLOR.main },
            { label: 'still to reach', value: Math.max(0, target - reached), color: COLOR.rest },
          ]}
        />
      </Panel>
      <Panel title="Value delivered">
        <Split
          title="Budget"
          total={budget.allocated}
          format={compactNaira}
          parts={[
            { label: 'delivered', value: budget.spent, color: COLOR.main },
            { label: 'not yet delivered', value: Math.max(0, budget.allocated - budget.spent), color: COLOR.rest },
          ]}
        />
      </Panel>
    </div>
  )
}

/** One programme, as this organisation delivers it. */
export function MdaProgrammeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { hasPermission } = useAuth()
  const canView = hasPermission('programme.view')
  const canViewActivities = hasPermission('activity.view')

  const { data: programme, isLoading, refetch } = useProgramme(id, canView)
  const activities = useActivities(id, canViewActivities)
  const { data: dashboard } = useDashboard(undefined, canView && hasPermission('dashboard.view'))
  const [creating, setCreating] = useState(false)

  if (!canView) return <NoAccess>You do not have permission to view programmes</NoAccess>
  if (isLoading) return <Loading label="Loading programme" />
  if (!programme) return <LoadError what="this programme" onRetry={() => void refetch()} />

  const decided = programme.approval_status === 'approved'
  const performance = dashboard?.metrics.programme_performance?.find((row) => row.programme_id === programme.id)
  // The server refuses an activity under a programme nobody has approved.
  const newActivity = hasPermission('activity.create') && decided && (
    <Button leftIcon={Plus} onClick={() => setCreating(true)}>
      New activity
    </Button>
  )

  return (
    <DetailPage
      title={programme.name}
      back={BACK}
      badges={<ProgrammeBadge programme={programme} />}
      sub={programme.objective}
      actions={newActivity}
    >
      {programme.approval_status === 'pending' && (
        <p className={styles.warn}>You can add activities once the System Administrator approves this programme</p>
      )}
      {programme.approval_status === 'rejected' && (
        <p className={styles.warn}>
          Sent back{programme.decision_note && `: ${programme.decision_note}`}. Edit it in Programmes and send it again
        </p>
      )}

      {performance && <Progress programme={performance} minimum={dashboard?.min_cell_size ?? null} />}

      {canViewActivities &&
        (activities.isError ? (
          <LoadError what="activities" onRetry={() => void activities.refetch()} />
        ) : (
          <ActivityTable
            caption={`Your activities under ${programme.name}`}
            activities={activities.data?.items ?? []}
            loading={activities.isLoading}
            action={newActivity}
          />
        ))}

      {creating && <ActivityFormModal open programmeId={programme.id} onClose={() => setCreating(false)} />}
    </DetailPage>
  )
}
