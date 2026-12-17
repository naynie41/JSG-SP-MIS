import { useNavigate } from 'react-router-dom'
import { FileBarChart, Plus } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { useBenefitFlags } from '@/features/benefits/hooks'
import { ChartNote, Meters, NothingYet } from '@/features/console/charts'
import { GenderSplit, GrowthPanel, ValuePanel } from '@/features/console/figures'
import { Attention, Hero } from '@/features/console/Overview'
import type { AttentionItem } from '@/features/console/Overview'
import { BenefitTypesPanel, BudgetPanel, ReachPanel } from '@/features/console/reports'
import { useDashboard } from '@/features/dashboard/hooks'
import type { DashboardMetrics } from '@/features/dashboard/types'
import { RecentPanel } from '@/features/notifications/RecentPanel'
import { useDuplicateQueue } from '@/features/registry/hooks'
import { isHeld } from '@/features/reports/counts'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime } from '@/lib/utils/datetime'
import styles from '@/features/console/console.module.css'

const DELIVERY = '/oversight/service-delivery'

/** What agencies have let run late or left undecided. This reader follows it up, not decides it. */
function LatePanel({ metrics }: { metrics: DashboardMetrics }) {
  const { hasPermission } = useAuth()
  const flags = useBenefitFlags({ status: 'open' }, hasPermission('benefit.view'))
  const duplicates = useDuplicateQueue({ state: 'awaiting', page: 1, per_page: 1 }, hasPermission('beneficiary.view'))
  const failed = [flags, duplicates].filter((query) => query.isError)

  const overdue = metrics.referrals?.overdue ?? 0
  const breaches = metrics.grievances?.sla_breaches ?? 0
  const doubled = flags.data?.length ?? 0
  const counts = duplicates.data?.counts

  const items: AttentionItem[] = [
    {
      count: overdue,
      label: overdue === 1 ? 'Overdue referral' : 'Overdue referrals',
      tone: 'bad',
      action: 'View',
      to: `${DELIVERY}?tab=referrals`,
    },
    {
      count: breaches,
      label: breaches === 1 ? 'Overdue grievance' : 'Overdue grievances',
      tone: 'bad',
      action: 'View',
      to: `${DELIVERY}?tab=grievances`,
    },
    {
      count: doubled,
      label: doubled === 1 ? 'Possible double benefit' : 'Possible double benefits',
      tone: 'warn',
      action: 'View',
      to: `${DELIVERY}?tab=flags`,
    },
    {
      count: (counts?.exact.awaiting ?? 0) + (counts?.probable.awaiting ?? 0),
      label: 'Duplicates waiting on agencies',
      tone: 'warn',
      action: 'View',
      to: `/oversight/beneficiaries?tab=${hasPermission('reporting.view') ? 'duplicates' : 'imports'}`,
    },
  ]

  return (
    <Attention
      items={items}
      loading={flags.isLoading || duplicates.isLoading}
      onRetry={failed.length > 0 ? () => failed.forEach((query) => void query.refetch()) : undefined}
    />
  )
}

const MOST = 6

/** The programmes with the furthest to go. A withheld count is left out, not turned into a share. */
function BehindPanel({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  const targeted = (metrics.programme_performance ?? []).filter((programme) => programme.target > 0)
  const behind = targeted
    .filter((programme) => !isHeld(programme.reached, minimum) && programme.reached < programme.target)
    .map((programme) => ({ label: programme.name ?? 'Unnamed programme', rate: programme.reached / programme.target }))
    .sort((a, b) => a.rate - b.rate)

  return (
    <Panel title="Furthest from target">
      {behind.length > 0 ? (
        <>
          <Meters rows={behind.slice(0, MOST)} />
          {behind.length > MOST && (
            <ChartNote>
              {MOST} of {behind.length} programmes still short of target
            </ChartNote>
          )}
        </>
      ) : (
        <NothingYet>{targeted.length > 0 ? 'Every programme has reached its target' : 'No targets set yet'}</NothingYet>
      )}
    </Panel>
  )
}

/** The whole state at a glance for the people who coordinate and monitor it. */
export function OversightOverviewPage() {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canView = hasPermission('dashboard.view')
  const { data, isLoading, refetch } = useDashboard(undefined, canView)

  if (!canView) return <NoAccess>You do not have access to the overview</NoAccess>
  if (isLoading) return <Loading label="Loading the state figures" />
  if (!data?.metrics) return <LoadError what="the state figures" onRetry={() => void refetch()} />

  const { metrics } = data
  const minimum = data.min_cell_size ?? null

  return (
    <>
      <div className={styles.bar}>
        <p className={styles.note}>Updated {formatDateTime(data.computed_at)}</p>
        {hasPermission('reporting.export') && (
          <Button variant="tertiary" leftIcon={FileBarChart} onClick={() => navigate('/oversight/reports?tab=build')}>
            Build a report
          </Button>
        )}
        {hasPermission('programme.create') && (
          <Button leftIcon={Plus} onClick={() => navigate('/oversight/programmes?new=1')}>
            New programme
          </Button>
        )}
      </div>

      <Hero
        title="People registered"
        reportTo={hasPermission('reporting.view') ? '/oversight/reports' : undefined}
        metrics={metrics}
        minimum={minimum}
      />

      <div className={`${styles.grid} ${styles.below}`}>
        <LatePanel metrics={metrics} />
        <RecentPanel />
        <BudgetPanel
          title="Budget delivered by each agency"
          rows={(metrics.mda_delivery ?? []).map((row) => ({
            name: row.mda ?? 'Unnamed agency',
            used: row.delivered_value,
            budget: row.allocated,
          }))}
        />
        <BehindPanel metrics={metrics} minimum={minimum} />
        <GrowthPanel points={metrics.trends?.beneficiaries_cumulative} />
        <ValuePanel points={metrics.trends?.disbursement} />
        <ReachPanel metrics={metrics} minimum={minimum} />
        <div className={styles.stack}>
          <BenefitTypesPanel metrics={metrics} />
          <Panel title="Women and men">
            <GenderSplit metrics={metrics} minimum={minimum} />
          </Panel>
        </div>
      </div>
    </>
  )
}
