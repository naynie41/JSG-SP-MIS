import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  Check,
  FileUp,
  HandCoins,
  History,
  LibraryBig,
  Megaphone,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, Panel } from '@/components/Console'
import { Icon } from '@/components/Icon/Icon'
import { Menu } from '@/components/Menu/Menu'
import { useDashboard } from '@/features/dashboard/hooks'
import type { DashboardMetrics } from '@/features/dashboard/types'
import { JIGAWA_LGAS, JIGAWA_VIEWBOX } from '@/features/public/jigawaLgas'
import { countText } from '@/features/reports/counts'
import { formatDateTime, formatDay } from '@/lib/utils/datetime'
import { auditAction } from './auditActions'
import { COLOR, Split } from './charts'
import { GrowthPanel, ValuePanel } from './figures'
import { useAdminSummary } from './hooks'
import { byLga, classLabel, classOf, lgaClasses } from './lgaScale'
import type { AdminKpis, AdminRegistrySnapshot } from './types'
import styles from './console.module.css'

const num = (value: number | null | undefined) => (value ?? 0).toLocaleString()

function Clear({ icon, children }: { icon: LucideIcon; children: string }) {
  return (
    <p className={styles.clear}>
      <span aria-hidden="true">
        <Icon icon={icon} size={20} />
      </span>
      {children}
    </p>
  )
}

/* ---------------------------------------------------------------------- hero */

const HERO_RAMP = ['var(--ramp-dark-1)', 'var(--ramp-dark-2)', 'var(--ramp-dark-3)', 'var(--ramp-dark-4)']

function HeroMap({ counts, minimum }: { counts: Record<string, number>; minimum: number | null }) {
  const [shown, setShown] = useState<string | null>(null)
  const figures = byLga(counts)
  const classes = lgaClasses([...figures.values()], HERO_RAMP)

  return (
    <div className={styles.heroMap}>
      <svg viewBox={JIGAWA_VIEWBOX} role="group" aria-label="Beneficiaries by LGA">
        {JIGAWA_LGAS.map((lga) => {
          const value = figures.get(lga.name) ?? 0
          return (
            <path
              key={lga.name}
              d={lga.d}
              role="img"
              tabIndex={0}
              aria-label={`${lga.name}, ${countText(value, minimum)}`}
              style={{ fill: classOf(value, classes).color }}
              onPointerEnter={() => setShown(lga.name)}
              onPointerLeave={() => setShown(null)}
              onFocus={() => setShown(lga.name)}
              onBlur={() => setShown(null)}
            />
          )
        })}
      </svg>
      <div className={styles.legend}>
        {classes.map((entry, index) => (
          <span key={entry.from}>
            <i style={{ background: entry.color }} aria-hidden="true" />
            {classLabel(entry, index === 0, num, true)}
          </span>
        ))}
        <output aria-hidden="true">{shown ? `${shown} ${countText(figures.get(shown) ?? 0, minimum)}` : 'Beneficiaries by LGA'}</output>
      </div>
    </div>
  )
}

function Hero({ metrics, minimum }: { metrics: DashboardMetrics; minimum: number | null }) {
  const figures = [
    { label: 'Households', value: metrics.registry.households?.total },
    { label: 'Active programmes', value: metrics.programmes.active },
    { label: 'Active activities', value: metrics.programmes.activities_active },
    { label: 'Benefits delivered', value: metrics.benefits.disbursed.benefit_count },
  ]

  return (
    <section className={styles.hero} aria-labelledby="overview-total">
      <div className={styles.lead}>
        <h2 id="overview-total">Total beneficiaries</h2>
        <p className={styles.big}>{num(metrics.registry.beneficiaries.total)}</p>
        <Link to="/admin/reports" className={styles.heroLink}>
          Full report <Icon icon={ArrowRight} size={16} />
        </Link>
        <dl className={styles.figures}>
          {figures.map((figure) => (
            <div key={figure.label}>
              <dt>{figure.label}</dt>
              <dd>{num(figure.value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <HeroMap counts={metrics.registry.beneficiaries.by_lga} minimum={minimum} />
    </section>
  )
}

/* -------------------------------------------------------------------- panels */

function Attention({ kpis, registry }: { kpis: AdminKpis; registry: AdminRegistrySnapshot }) {
  const inactiveMdas = kpis.mdas_registered - kpis.mdas_active
  const items = [
    {
      count: registry.imports_failed,
      label: registry.imports_failed === 1 ? 'Failed import' : 'Failed imports',
      tone: 'bad',
      action: 'View',
      to: '/admin/registry?tab=imports',
    },
    {
      count: registry.duplicates_pending,
      label: registry.duplicates_pending === 1 ? 'Duplicate to resolve' : 'Duplicates to resolve',
      tone: 'warn',
      action: 'View',
      to: '/admin/registry?tab=quality',
    },
    {
      count: kpis.users_without_mfa,
      label: `${kpis.users_without_mfa === 1 ? 'Account' : 'Accounts'} without two-factor sign-in`,
      tone: 'warn',
      action: 'View',
      to: '/admin/access',
    },
    {
      count: kpis.users_suspended,
      label: kpis.users_suspended === 1 ? 'Suspended account' : 'Suspended accounts',
      action: 'View',
      to: '/admin/access',
    },
    {
      count: inactiveMdas,
      label: inactiveMdas === 1 ? 'Inactive MDA' : 'Inactive MDAs',
      action: 'View',
      to: '/admin/organization',
    },
  ].filter((item) => item.count > 0)

  return (
    <Panel title="Needs attention">
      {items.length === 0 ? (
        <Clear icon={Check}>Nothing needs attention</Clear>
      ) : (
        <ul className={styles.rows}>
          {items.map((item) => (
            <li key={item.label} className={styles.attention} data-tone={item.tone}>
              <strong>{num(item.count)}</strong>
              <span>{item.label}</span>
              <Link to={item.to} className={styles.pill} aria-label={`${item.action}: ${item.label}`}>
                {item.action}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Accounts({ kpis }: { kpis: AdminKpis }) {
  const items = [
    {
      icon: Users,
      label: 'Users',
      note: `${num(kpis.users_active)} active, ${num(kpis.users_suspended)} suspended`,
      value: kpis.users_total,
      to: '/admin/access',
    },
    { icon: Building2, label: 'MDAs', value: kpis.mdas_registered, to: '/admin/organization' },
    {
      icon: HandCoins,
      label: 'Development partners',
      value: kpis.development_partners,
      to: '/admin/organization?tab=partners',
    },
  ]

  return (
    <Panel title="Accounts">
      <ul className={styles.rows}>
        {items.map((item) => (
          <li key={item.label}>
            <Link to={item.to} className={styles.account}>
              <span className={styles.accountMark} aria-hidden="true">
                <Icon icon={item.icon} size={18} />
              </span>
              <span>
                {item.label}
                {item.note && <small>{item.note}</small>}
              </span>
              <strong>{num(item.value)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function DataQuality({ registry }: { registry: AdminRegistrySnapshot }) {
  const other =
    registry.imports_total - registry.imports_completed - registry.imports_in_progress - registry.imports_failed

  return (
    <Panel
      title="Data quality"
      aside={
        <Link to="/admin/registry" className={styles.link}>
          Open registry
        </Link>
      }
    >
      {registry.imports_total === 0 ? (
        <Clear icon={FileUp}>No imports yet</Clear>
      ) : (
        <>
          <Split
            title="Rows imported"
            total={registry.rows_total}
            parts={[
              { label: 'accepted', value: registry.rows_valid, color: COLOR.main },
              { label: 'rejected', value: registry.rows_invalid, color: COLOR.attention },
            ]}
          />
          <Split
            title="Possible duplicates"
            total={registry.duplicates_surfaced}
            parts={[
              { label: 'resolved', value: registry.duplicates_resolved, color: COLOR.main },
              { label: 'waiting', value: registry.duplicates_pending, color: COLOR.attention },
            ]}
          />
          <Split
            title="Import files"
            total={registry.imports_total}
            parts={[
              { label: 'completed', value: registry.imports_completed, color: COLOR.main },
              { label: 'in progress', value: registry.imports_in_progress, color: COLOR.second },
              { label: 'failed', value: registry.imports_failed, color: COLOR.danger },
              ...(other > 0 ? [{ label: 'other', value: other, color: COLOR.rest }] : []),
            ]}
          />
        </>
      )}
    </Panel>
  )
}

/* ---------------------------------------------------------------------- page */

/**
 * The System Administrator's first screen: the size of the registry, what needs a
 * decision, and what changed. Each figure links to the page that acts on it.
 *
 * Registry and delivery figures come from the scoped dashboard, the same source the
 * Reports page reads, so the two can never disagree. Account and import figures come
 * from the governance summary.
 */
export function AdminOverviewPage() {
  const navigate = useNavigate()
  const summary = useAdminSummary()
  const dashboard = useDashboard()

  if (summary.isLoading || dashboard.isLoading) return <Loading label="Loading overview" />
  if (!summary.data) return <LoadError what="the overview" onRetry={() => void summary.refetch()} />

  const { kpis, registry, recent_activity: changes } = summary.data
  const metrics = dashboard.data?.metrics

  return (
    <>
      <div className={styles.bar}>
        <p className={styles.note}>Updated {formatDateTime(summary.data.generated_at)}</p>
        <Button
          variant="tertiary"
          leftIcon={Megaphone}
          onClick={() => navigate('/admin/settings?tab=notifications')}
        >
          Broadcast
        </Button>
        <Menu
          label="Create"
          button={{ text: 'New', icon: Plus }}
          actions={[
            { label: 'User', icon: UserPlus, onSelect: () => navigate('/admin/access?new=1') },
            { label: 'MDA', icon: Building2, onSelect: () => navigate('/admin/organization?new=1') },
            {
              label: 'Development partner',
              icon: HandCoins,
              onSelect: () => navigate('/admin/organization?tab=partners&new=1'),
            },
            { label: 'Programme', icon: LibraryBig, onSelect: () => navigate('/admin/catalog?new=1') },
          ]}
        />
      </div>

      {metrics ? (
        <Hero metrics={metrics} minimum={dashboard.data?.min_cell_size ?? null} />
      ) : (
        <LoadError what="the registry figures" onRetry={() => void dashboard.refetch()} />
      )}

      <div className={`${styles.grid} ${styles.below}`}>
        <Attention kpis={kpis} registry={registry} />
        <Accounts kpis={kpis} />
        {metrics && (
          <>
            <GrowthPanel points={metrics.trends?.beneficiaries_cumulative} />
            <ValuePanel points={metrics.trends?.disbursement} />
          </>
        )}
        <DataQuality registry={registry} />
        <Panel
          title="Recent changes"
          aside={
            <Link to="/admin/settings?tab=audit" className={styles.link}>
              Audit log
            </Link>
          }
        >
          {changes.length === 0 ? (
            <Clear icon={History}>No changes yet</Clear>
          ) : (
            <ul className={styles.rows}>
              {changes.slice(0, 6).map((change) => (
                <li key={change.id} className={styles.change}>
                  <span>{auditAction(change.action)}</span>
                  <time dateTime={change.at ?? undefined}>{formatDay(change.at)}</time>
                  <small>
                    {change.actor}
                    {change.actor_mda && `, ${change.actor_mda}`}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
