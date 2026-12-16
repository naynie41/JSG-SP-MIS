import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import type { BadgeVariant } from '@/components/Badge/Badge'
import { Icon } from '@/components/Icon/Icon'
import { shareOf } from '@/features/console/charts'
import type { TrafficLight } from '@/features/dashboard/types'
import { compactNaira } from '@/features/reports/charts/geometry'
import { plural } from '@/lib/utils/text'
import { length } from './charts'
import type { Tone } from './charts'
import { useExecutive } from './context'
import { figure, peopleShare, peopleText } from './format'
import { BASE } from './model'
import type { Programme } from './model'
import styles from './executive.module.css'

/** Furniture shared by the executive pages. */

export function More({ to, children }: { to: string; children: string }) {
  const { href } = useExecutive()
  return (
    <Link className={styles.more} to={href(to)}>
      {children}
      <Icon icon={ArrowRight} size={16} />
    </Link>
  )
}

export function Meter({ part, whole, tone }: { part: number; whole: number; tone?: Tone }) {
  return (
    <span className={styles.meter} aria-hidden="true">
      <b data-tone={tone} style={length(part, whole)} />
    </span>
  )
}

export interface TileFigure {
  value: string
  label: string
}

export function Tiles({ label, items }: { label: string; items: TileFigure[] }) {
  return (
    <dl className={styles.tiles} aria-label={label} data-count={items.length}>
      {items.map((item) => (
        <div key={item.label} className={styles.tile}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/* ------------------------------------------------------------ how it is going */

export const STATUS: Record<TrafficLight, { label: string; tone?: Tone; badge: BadgeVariant }> = {
  green: { label: 'On track', tone: 'good', badge: 'success' },
  yellow: { label: 'Behind', tone: 'warn', badge: 'warning' },
  red: { label: 'Far behind', tone: 'bad', badge: 'danger' },
  unrated: { label: 'No target', badge: 'neutral' },
}

export function Status({ light }: { light: TrafficLight }) {
  return (
    <Badge variant={STATUS[light].badge} dot>
      {STATUS[light].label}
    </Badge>
  )
}

export function leadAgency({ agencies }: Programme): string {
  if (agencies.length === 0) return 'No agency named'
  return agencies.length === 1 ? agencies[0] : `${agencies[0]} and ${plural(agencies.length - 1, 'other')}`
}

export function ProgrammeRows({ programmes, money = false }: { programmes: Programme[]; money?: boolean }) {
  const { model, href } = useExecutive()
  const { minimum } = model

  return (
    <ul className={styles.rows}>
      {programmes.map((programme) => {
        const { target, reached, budget, spent, light } = programme
        const [share, of] = money
          ? [shareOf(spent, budget), `of ${compactNaira(budget)}`]
          : target > 0
            ? [peopleShare(reached, target, minimum), `${peopleText(reached, minimum)} of ${figure(target)}`]
            : [peopleText(reached, minimum), 'reached']
        return (
          <li key={programme.id}>
            <Link className={styles.row} to={href(`${BASE}/programmes/${programme.id}`)}>
              <span className={styles.rowName}>
                <strong>{programme.name}</strong>
                <small>{leadAgency(programme)}</small>
              </span>
              <Meter
                part={money ? spent : reached}
                whole={money ? budget : target}
                tone={money ? undefined : STATUS[light].tone}
              />
              <span className={styles.rowFigure}>
                <b>{share}</b>
                <small>{of}</small>
              </span>
              <Status light={light} />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
