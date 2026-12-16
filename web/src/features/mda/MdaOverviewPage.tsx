import { Link, useNavigate } from 'react-router-dom'
import { Bell, CalendarPlus, ClipboardList, FileUp, HandHeart, Plus, Split, UserSearch } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { Menu } from '@/components/Menu/Menu'
import { useBenefitFlags } from '@/features/benefits/hooks'
import { GenderSplit, GrowthPanel, ValuePanel } from '@/features/console/figures'
import { Attention, Clear, Hero } from '@/features/console/Overview'
import type { AttentionItem } from '@/features/console/Overview'
import { BenefitTypesPanel, ReachPanel } from '@/features/console/reports'
import { useDashboard } from '@/features/dashboard/hooks'
import type { DashboardMetrics } from '@/features/dashboard/types'
import { useNotifications } from '@/features/notifications/hooks'
import { linkFor } from '@/features/notifications/links'
import { useDuplicateQueue } from '@/features/registry/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime, formatDay } from '@/lib/utils/datetime'
import { useMdaActionRequired, useUploadsToFinish } from './hooks'
import styles from '@/features/console/console.module.css'

const DELIVERY = '/mda/service-delivery'

const CREATE = [
  { label: 'Activity', icon: CalendarPlus, to: '/mda/programmes?tab=activities&new=1', permission: 'activity.create' },
  { label: 'Beneficiary upload', icon: FileUp, to: '/mda/beneficiaries?tab=imports&new=1', permission: 'beneficiary.create' },
  { label: 'Referral', icon: Split, to: `${DELIVERY}?tab=referrals&new=1`, permission: 'referral.create' },
  { label: 'Request to serve', icon: UserSearch, to: '/mda/duplicate-resolution?tab=check', permission: 'beneficiary-lookup.view' },
  { label: 'Programme', icon: ClipboardList, to: '/mda/programmes?new=1', permission: 'programme.create' },
]

/* ----------------------------------------------------------- needs attention */

/**
 * Every queue waiting on this organisation. Counts are live, not from the dashboard
 * snapshot, and each one leads to the list that clears it.
 */
function WaitingPanel({ overdue }: { overdue: number }) {
  const { hasPermission } = useAuth()
  const sees = {
    registry: hasPermission('beneficiary.view'),
    benefits: hasPermission('benefit.view'),
  }
  const actions = useMdaActionRequired()
  const duplicates = useDuplicateQueue({ state: 'awaiting', page: 1, per_page: 1 }, sees.registry)
  const uploads = useUploadsToFinish(sees.registry)
  const flags = useBenefitFlags({ status: 'open' }, sees.benefits)

  const queries = [actions, duplicates, uploads, flags]
  const failed = queries.filter((query) => query.isError)

  const referrals = actions.data?.pending_referrals ?? 0
  const breached = actions.data?.breached_grievances ?? 0
  const counts = duplicates.data?.counts

  const items: AttentionItem[] = [
    overdue > 0
      ? {
          count: overdue,
          label: overdue === 1 ? 'Overdue referral' : 'Overdue referrals',
          note: referrals > 0 ? `${referrals.toLocaleString()} waiting for your answer` : undefined,
          tone: 'bad',
          action: 'Open',
          to: `${DELIVERY}?tab=referrals`,
        }
      : {
          count: referrals,
          label: referrals === 1 ? 'Referral to answer' : 'Referrals to answer',
          tone: 'warn',
          action: 'Answer',
          to: `${DELIVERY}?tab=referrals`,
        },
    {
      count: actions.data?.pending_service_requests ?? 0,
      label: actions.data?.pending_service_requests === 1 ? 'Request to serve to answer' : 'Requests to serve to answer',
      tone: 'warn',
      action: 'Answer',
      to: `${DELIVERY}?tab=service-requests`,
    },
    {
      count: actions.data?.open_grievances ?? 0,
      label: actions.data?.open_grievances === 1 ? 'Open grievance' : 'Open grievances',
      note: breached > 0 ? `${breached.toLocaleString()} overdue` : undefined,
      tone: breached > 0 ? 'bad' : 'warn',
      action: 'Open',
      to: `${DELIVERY}?tab=grievances`,
    },
    {
      count: (counts?.exact.awaiting ?? 0) + (counts?.probable.awaiting ?? 0),
      label: 'Duplicates to decide',
      tone: 'warn',
      action: 'Decide',
      // The band with work in it: the page opens on already-registered people.
      to: `/mda/duplicate-resolution${counts && counts.exact.awaiting === 0 ? '?tab=possible' : ''}`,
    },
    {
      count: uploads.data ?? 0,
      label: uploads.data === 1 ? 'Upload to finish' : 'Uploads to finish',
      tone: 'warn',
      action: 'Finish',
      to: '/mda/beneficiaries?tab=imports',
    },
    {
      count: flags.data?.length ?? 0,
      label: flags.data?.length === 1 ? 'Possible double benefit' : 'Possible double benefits',
      tone: 'warn',
      action: 'Check',
      to: `${DELIVERY}?tab=flags`,
    },
  ]

  return (
    <Attention
      items={items}
      loading={queries.some((query) => query.isLoading)}
      onRetry={failed.length > 0 ? () => failed.forEach((query) => void query.refetch()) : undefined}
    />
  )
}

/* ----------------------------------------------------------- recent activity */

function RecentPanel() {
  const { user } = useAuth()
  const { data, isLoading, refetch } = useNotifications(true)
  const recent = (data?.items ?? []).slice(0, 4)

  return (
    <Panel title="Recent activity">
      {isLoading ? (
        <Loading label="Loading recent activity" />
      ) : !data ? (
        <LoadError what="recent activity" onRetry={() => void refetch()} />
      ) : recent.length === 0 ? (
        <Clear icon={Bell}>Nothing yet</Clear>
      ) : (
        <ul className={styles.rows}>
          {recent.map((item) => {
            const to = linkFor(item, user?.role?.key)
            return (
              <li key={item.id} className={styles.change}>
                <span>{to ? <Link to={to}>{item.subject}</Link> : item.subject}</span>
                <time dateTime={item.created_at ?? undefined}>{formatDay(item.created_at)}</time>
                <small>{item.body}</small>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/* --------------------------------------------------------------- first visit */

function GetStarted() {
  const { hasPermission } = useAuth()
  const steps = [
    { label: 'Check your programmes', action: 'View', to: '/mda/programmes', permission: 'programme.view' },
    { label: 'Create an activity', action: 'Create', to: CREATE[0].to, permission: 'activity.create' },
    { label: 'Upload your beneficiaries', action: 'Upload', to: CREATE[1].to, permission: 'beneficiary.create' },
  ].filter((step) => hasPermission(step.permission))

  return (
    <Panel title="Get started">
      <ol className={styles.rows}>
        {steps.map((step, index) => (
          <li key={step.label} className={styles.attention}>
            <strong>{index + 1}</strong>
            <span>{step.label}</span>
            <Link to={step.to} className={styles.pill} aria-label={`${step.action}: ${step.label}`}>
              {step.action}
            </Link>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

function Charts({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  return (
    <>
      <GrowthPanel points={metrics.trends?.beneficiaries_cumulative} />
      <ValuePanel points={metrics.trends?.disbursement} />
      <ReachPanel metrics={metrics} minimum={minimum} />
      <div className={styles.stack}>
        <BenefitTypesPanel metrics={metrics} />
        <Panel title="Women and men">
          <GenderSplit metrics={metrics} minimum={minimum} />
        </Panel>
      </div>
    </>
  )
}

/* ---------------------------------------------------------------------- page */

/** The first screen of the MDA console: who is registered, what is waiting, what happened. */
export function MdaOverviewPage() {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canView = hasPermission('dashboard.view')
  const { data, isLoading, refetch } = useDashboard(undefined, canView)

  if (!canView) return <NoAccess>You do not have access to the overview</NoAccess>

  const metrics = data?.metrics
  const minimum = data?.min_cell_size ?? null
  const nobody = metrics?.registry.beneficiaries.total === 0
  const create = CREATE.filter((item) => hasPermission(item.permission))

  return (
    <>
      <div className={styles.bar}>
        <p className={styles.note}>{data && `Updated ${formatDateTime(data.computed_at)}`}</p>
        {hasPermission('benefit.create') && (
          <Button variant="tertiary" leftIcon={HandHeart} onClick={() => navigate(`${DELIVERY}?new=1`)}>
            Record delivery
          </Button>
        )}
        {create.length > 0 && (
          <Menu
            label="Create"
            button={{ text: 'New', icon: Plus }}
            actions={create.map(({ label, icon, to }) => ({ label, icon, onSelect: () => navigate(to) }))}
          />
        )}
      </div>

      {isLoading ? (
        <Loading label="Loading your figures" />
      ) : metrics ? (
        <Hero
          title="People registered"
          reportTo={hasPermission('reporting.view') ? '/mda/reports' : undefined}
          metrics={metrics}
          minimum={minimum}
        />
      ) : (
        <LoadError what="your figures" onRetry={() => void refetch()} />
      )}

      <div className={`${styles.grid} ${styles.below}`}>
        {nobody && <GetStarted />}
        <WaitingPanel overdue={metrics?.referrals?.overdue ?? 0} />
        <RecentPanel />
        {metrics && !nobody && <Charts metrics={metrics} minimum={minimum} />}
      </div>
    </>
  )
}
