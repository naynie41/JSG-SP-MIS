import { useState } from 'react'
import { Archive, Pencil, Plus } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess, Page, PageActions, Panel } from '@/components/Console'
import type { PageTab } from '@/components/Console'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { BarPanel, COLOR, Split } from '@/features/console/charts'
import { DetailPage, Facts } from '@/features/console/Detail'
import { BudgetPanel } from '@/features/console/reports'
import { useBack } from '@/features/console/useBack'
import { useDashboard } from '@/features/dashboard/hooks'
import type { ProgrammePerformance } from '@/features/dashboard/types'
import { GraduationCriteriaCard } from '@/features/graduation/GraduationCriteriaCard'
import { GraduationHistoryCard } from '@/features/graduation/GraduationHistoryCard'
import { compactNaira } from '@/features/reports/charts/geometry'
import { countText, drawnCount } from '@/features/reports/counts'
import { useAuth } from '@/lib/auth/AuthProvider'
import { groupBy } from '@/lib/utils/groupBy'
import { sentence } from '@/lib/utils/text'
import { ActivityFormModal } from './ActivityFormModal'
import { ActivityTable } from './ActivityTable'
import { EnrollmentsPanel } from './EnrollmentsPanel'
import { useActivities, useArchiveProgramme, useProgramme } from './hooks'
import { ProgrammeBadge } from './ProgrammeBadge'
import { ProgrammeFormModal } from './ProgrammeFormModal'
import type { Programme } from './types'
import styles from '@/features/console/console.module.css'

function Progress({ programme, minimum }: { programme: ProgrammePerformance; minimum: number | null }) {
  const { target, budget } = programme
  const reached = drawnCount(programme.reached, minimum)
  if (target === 0 && budget.allocated === 0) return null

  return (
    <div className={`${styles.even} ${styles.above}`}>
      <Panel title="People reached">
        <Split
          title="Target"
          total={target}
          parts={[
            { label: 'reached', value: reached, color: COLOR.main, text: countText(programme.reached, minimum) },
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

function ActivitiesTab({ programme }: { programme: Programme }) {
  const { hasPermission } = useAuth()
  const { data, isLoading, isError, refetch } = useActivities(programme.id)
  const [creating, setCreating] = useState(false)

  if (isError) return <LoadError what="activities" onRetry={() => void refetch()} />

  // The server refuses an activity under a programme nobody has approved.
  const newActivity = hasPermission('activity.create') && programme.approval_status === 'approved' && (
    <Button leftIcon={Plus} onClick={() => setCreating(true)}>
      New activity
    </Button>
  )

  return (
    <>
      <PageActions>{newActivity}</PageActions>
      <ActivityTable
        caption={`Activities under ${programme.name}`}
        activities={data?.items ?? []}
        loading={isLoading}
        action={newActivity}
      />
      {creating && <ActivityFormModal open programmeId={programme.id} onClose={() => setCreating(false)} />}
    </>
  )
}

/** Who is delivering it, for a programme more than one agency runs. */
function AgenciesTab({ programme }: { programme: ProgrammePerformance }) {
  const agencies = [...groupBy(programme.activities, (activity) => activity.mda ?? 'Unnamed agency')].map(([label, own]) => {
    return {
      label,
      target: own.reduce((sum, activity) => sum + activity.target, 0),
      spent: own.reduce((sum, activity) => sum + activity.budget.spent, 0),
      budget: own.reduce((sum, activity) => sum + activity.budget.allocated, 0),
    }
  })

  return (
    <div className={styles.even}>
      <BarPanel
        title="People each agency plans to reach"
        unit="people"
        rows={agencies.map(({ label, target }) => ({ label, value: target })).sort((a, b) => b.value - a.value)}
      />
      <BudgetPanel
        title="Budget delivered by each agency"
        rows={agencies.map(({ label, spent, budget }) => ({ name: label, used: spent, budget }))}
      />
    </div>
  )
}

function DetailsTab({ programme }: { programme: Programme }) {
  return (
    <div className={styles.even}>
      <Panel title="Programme">
        <Facts
          items={[
            { label: 'For', value: programme.type === 'household' ? 'Households' : 'Individuals' },
            { label: 'Benefit', value: programme.benefit_category && sentence(programme.benefit_category) },
            {
              label: 'Created by',
              value: programme.is_central === false ? programme.owner_mda?.name : 'State catalogue',
            },
          ]}
        />
      </Panel>
      <Panel title="Who is eligible">
        {programme.eligibility.length === 0 ? (
          <p>Everyone</p>
        ) : (
          <>
            <Facts
              items={programme.eligibility.map((rule) => ({
                label: rule.label ?? sentence(rule.attribute ?? 'rule'),
                value: rule.value && sentence(String(rule.value)),
              }))}
            />
            <p className={`${styles.note} ${styles.below}`}>
              {programme.enforce_eligibility
                ? 'Anyone who does not meet this cannot be enrolled'
                : 'Anyone who does not meet this can still be enrolled, and is marked'}
            </p>
          </>
        )}
      </Panel>
    </div>
  )
}

/**
 * One programme. An MDA reads its own activities and enrolments under it; a reader with no
 * organisation reads every agency's. The server does the scoping (Decisions §10).
 */
export function ProgrammeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const back = useBack('Programmes', 'programmes')
  const { hasPermission, user } = useAuth()
  const canView = hasPermission('programme.view')
  // An MDA holds `programme.edit` for its own proposals, which it corrects from its list.
  const administers = hasPermission('programme.edit') && !user?.mda

  const { data: programme, isLoading, refetch } = useProgramme(id, canView)
  const { data: dashboard } = useDashboard(undefined, canView && hasPermission('dashboard.view'))
  const archive = useArchiveProgramme()
  const [open, setOpen] = useState<'edit' | 'archive' | null>(null)

  if (!canView) return <NoAccess>You do not have permission to view programmes</NoAccess>
  if (isLoading) return <Loading label="Loading programme" />
  if (!programme) return <LoadError what="this programme" onRetry={() => void refetch()} />

  const minimum = dashboard?.min_cell_size ?? null
  const performance = dashboard?.metrics.programme_performance?.find((row) => row.programme_id === programme.id)

  const tabs: PageTab[] = [
    ...(hasPermission('activity.view')
      ? [{ id: 'activities', label: 'Activities', content: <ActivitiesTab programme={programme} /> }]
      : []),
    ...(hasPermission('enrollment.view')
      ? [
          {
            id: 'enrolled',
            label: programme.type === 'household' ? 'Households enrolled' : 'People enrolled',
            content: <EnrollmentsPanel programme={programme} />,
          },
        ]
      : []),
    // Who does how much of it. One agency's share of its own programme is the whole.
    ...(performance && performance.mdas.length > 1
      ? [{ id: 'agencies', label: 'Agencies', content: <AgenciesTab programme={performance} /> }]
      : []),
    ...(hasPermission('graduation.view')
      ? [
          {
            id: 'graduation',
            label: 'Graduation',
            content: (
              <div className={styles.even}>
                <GraduationCriteriaCard programmeId={programme.id} />
                <GraduationHistoryCard programmeId={programme.id} />
              </div>
            ),
          },
        ]
      : []),
    { id: 'details', label: 'Details', content: <DetailsTab programme={programme} /> },
  ]

  return (
    <DetailPage
      title={programme.name}
      back={back}
      badges={<ProgrammeBadge programme={programme} />}
      sub={programme.objective}
      actions={
        administers &&
        programme.status !== 'archived' && (
          <>
            <Button variant="tertiary" leftIcon={Archive} onClick={() => setOpen('archive')}>
              Archive
            </Button>
            <Button variant="tertiary" leftIcon={Pencil} onClick={() => setOpen('edit')}>
              Edit
            </Button>
          </>
        )
      }
    >
      {programme.approval_status === 'pending' && (
        <p className={`${styles.warn} ${styles.above}`}>
          Activities can be added once the System Administrator approves this programme
        </p>
      )}
      {programme.approval_status === 'rejected' && (
        <p className={`${styles.warn} ${styles.above}`}>
          Sent back{programme.decision_note && `: ${programme.decision_note}`}. Edit it in Programmes and send it again
        </p>
      )}

      {performance && <Progress programme={performance} minimum={minimum} />}

      <Page label={programme.name} tabs={tabs} />

      {open === 'edit' && <ProgrammeFormModal open programme={programme} onClose={() => setOpen(null)} />}
      <ConfirmDialog
        open={open === 'archive'}
        danger
        title="Archive this programme?"
        confirmLabel="Archive"
        loading={archive.isPending}
        onCancel={() => setOpen(null)}
        onConfirm={() => archive.mutate(programme.id, { onSettled: () => setOpen(null) })}
      >
        No new activity can be created under <strong>{programme.name}</strong>. Its history is kept.
      </ConfirmDialog>
    </DetailPage>
  )
}
