import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Icon } from '@/components/Icon/Icon'
import styles from './console.module.css'

export interface DetailPageProps {
  /** The record's own name; the page's one h1. */
  title: string
  back: { label: string; to: string }
  badges?: ReactNode
  actions?: ReactNode
  /** One quiet line under the title: 'Dutse, Sakwaya', 'Uploaded 15 Dec 2026'. */
  sub?: ReactNode
  children: ReactNode
}

/** One record opened from a list: the way back, its name and state, what can be done to it. */
export function DetailPage({ title, back, badges, actions, sub, children }: DetailPageProps) {
  return (
    <div className={styles.console}>
      <Link to={back.to} className={styles.back}>
        <Icon icon={ArrowLeft} size={16} />
        {back.label}
      </Link>
      <header className={styles.detailHead}>
        <div>
          <h1>{title}</h1>
          {badges}
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      {children}
    </div>
  )
}

/** A list opened on its own address, outside a console that already names it. */
export function ListPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.console}>
      <header className={styles.detailHead}>
        <h1>{title}</h1>
      </header>
      {children}
    </div>
  )
}

export interface Fact {
  label: string
  value: ReactNode
}

/** A record's fields, label above value, as many columns as fit. Empty ones say so. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className={styles.facts}>
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || <span className={styles.note}>Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Settings as label and value on one line each. */
export function Pairs({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className={styles.pairs}>
      {items.flatMap(([label, value]) => [<dt key={label}>{label}</dt>, <dd key={`${label} value`}>{value}</dd>])}
    </dl>
  )
}

export interface Step {
  label: string
  at: ReactNode
  note?: ReactNode
}

/** What has happened to a record, in order. */
export function Steps({ items }: { items: Step[] }) {
  return (
    <ol className={styles.steps}>
      {items.map((step) => (
        <li key={step.label}>
          <span>{step.label}</span>
          <time>{step.at}</time>
          {step.note && <p>{step.note}</p>}
        </li>
      ))}
    </ol>
  )
}
