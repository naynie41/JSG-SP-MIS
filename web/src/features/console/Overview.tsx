import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Loading, Panel, TextButton } from '@/components/Console'
import { Icon } from '@/components/Icon/Icon'
import type { DashboardMetrics } from '@/features/dashboard/types'
import { JIGAWA_LGAS, JIGAWA_VIEWBOX } from '@/features/public/jigawaLgas'
import { countText } from '@/features/reports/counts'
import { byLga, classLabel, classOf, lgaClasses } from './lgaScale'
import styles from './console.module.css'

/* The first screen of a console: how many people, where they are, and what is waiting. */

const num = (value: number | null | undefined) => (value ?? 0).toLocaleString()

export function Clear({ icon = Check, children }: { icon?: LucideIcon; children: string }) {
  return (
    <p className={styles.clear}>
      <span aria-hidden="true">
        <Icon icon={icon} size={20} />
      </span>
      {children}
    </p>
  )
}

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

export function Hero({
  title,
  reportTo,
  metrics,
  minimum,
}: {
  title: string
  /** Omit when the reader may not open reports. */
  reportTo?: string
  metrics: DashboardMetrics
  minimum: number | null
}) {
  const figures = [
    { label: 'Households', value: metrics.registry.households?.total },
    { label: 'Active programmes', value: metrics.programmes.active },
    { label: 'Active activities', value: metrics.programmes.activities_active },
    { label: 'Benefits delivered', value: metrics.benefits.disbursed.benefit_count },
  ]

  return (
    <section className={styles.hero} aria-labelledby="overview-total">
      <div className={styles.lead}>
        <h2 id="overview-total">{title}</h2>
        <p className={styles.big}>{num(metrics.registry.beneficiaries.total)}</p>
        {reportTo && (
          <Link to={reportTo} className={styles.heroLink}>
            Full report <Icon icon={ArrowRight} size={16} />
          </Link>
        )}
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

export interface AttentionItem {
  count: number
  label: string
  note?: string
  tone?: 'bad' | 'warn'
  /** The link's word: 'View', 'Decide'. */
  action: string
  to: string
}

/**
 * What is waiting on the reader. Items at zero are left out. A count that failed to load is
 * never read as zero: the panel says so instead of announcing a cleared queue.
 */
export function Attention({
  items,
  loading = false,
  onRetry,
}: {
  items: AttentionItem[]
  loading?: boolean
  /** Set when a count could not be loaded. */
  onRetry?: () => void
}) {
  const waiting = items.filter((item) => item.count > 0)

  return (
    <Panel title="Needs attention">
      {onRetry && (
        <p className={styles.alert} role="alert">
          Some of this could not be loaded. <TextButton onClick={onRetry}>Try again</TextButton>
        </p>
      )}
      {loading ? (
        <Loading label="Checking what needs attention" />
      ) : waiting.length === 0 ? (
        !onRetry && <Clear>Nothing needs attention</Clear>
      ) : (
        <ul className={styles.rows}>
          {waiting.map((item) => (
            <li key={item.label} className={styles.attention} data-tone={item.tone}>
              <strong>{num(item.count)}</strong>
              <span>
                {item.label}
                {item.note && <small>{item.note}</small>}
              </span>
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
