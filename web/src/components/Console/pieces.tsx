import type { ReactNode } from 'react'
import { useId } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Lock, RefreshCw } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Icon } from '@/components/Icon/Icon'
import { Spinner } from '@/components/Spinner/Spinner'
import { cn } from '@/lib/utils/cn'
import styles from './Console.module.css'

/** What a list or page says when it has nothing to show. */
interface BlankProps {
  icon: LucideIcon
  title: string
  /** One line on what to do, only where the title does not already say it. */
  children?: ReactNode
  action?: ReactNode
}

export function Blank({ icon, title, children, action }: BlankProps) {
  return (
    <div className={styles.blank}>
      <span className={styles.blankMark}>
        <Icon icon={icon} size={22} />
      </span>
      <strong className={styles.blankTitle}>{title}</strong>
      {children && <span className={styles.muted}>{children}</span>}
      {action}
    </div>
  )
}

/** A whole tab with nothing in it yet. */
export function BlankPanel(props: BlankProps) {
  return (
    <div className={styles.tableBox}>
      <Blank {...props} />
    </div>
  )
}

export function NoAccess({ children }: { children: string }) {
  return <BlankPanel icon={Lock} title={children} />
}

export function LoadError({ what, onRetry }: { what: string; onRetry?: () => void }) {
  return (
    <BlankPanel
      icon={RefreshCw}
      title={`Could not load ${what}`}
      action={
        onRetry && (
          <Button variant="tertiary" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  )
}

export function Loading({ label }: { label: string }) {
  return (
    <div className={styles.loading}>
      <Spinner size={24} label={label} />
    </div>
  )
}

/** A white card with a title and, on the right, a link or a short note. */
export function Panel({
  title,
  aside,
  className,
  children,
}: {
  title: string
  aside?: ReactNode
  className?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section className={cn(styles.panel, className)} aria-labelledby={id}>
      <header className={styles.panelHead}>
        <h2 id={id} className={styles.panelTitle}>
          {title}
        </h2>
        {aside && <div className={styles.panelAside}>{aside}</div>}
      </header>
      {children}
    </section>
  )
}

export interface Stat {
  label: string
  value: string
  note?: string
}

/** The strip of headline figures above a page's charts. */
export function Stats({ label, items }: { label: string; items: Stat[] }) {
  return (
    <dl className={styles.stats} aria-label={label}>
      {items.map((item) => (
        <div key={item.label} className={styles.stat}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.note && <dd className={styles.statNote}>{item.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

/** A name with a second, quieter line under it. */
export function TwoLine({ main, sub }: { main: ReactNode; sub?: ReactNode }) {
  return (
    <span>
      <strong>{main}</strong>
      {sub && <span className={styles.sub}>{sub}</span>}
    </span>
  )
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className={styles.muted}>{children}</span>
}

interface SelectionBarProps {
  count: number
  /** Offered while some rows are still unselected. */
  onAll?: { label: string; select: () => void }
  onClear: () => void
  /** What can be done to the selected rows. */
  children: ReactNode
}

/** What can be done to the rows ticked in a list. Not there until one is ticked. */
export function SelectionBar({ count, onAll, onClear, children }: SelectionBarProps) {
  if (count === 0) return null
  return (
    <div className={styles.selection} role="group" aria-label="Selected rows">
      <span role="status">{count.toLocaleString()} selected</span>
      {onAll && <TextButton onClick={onAll.select}>{onAll.label}</TextButton>}
      <TextButton onClick={onClear}>Clear</TextButton>
      <span className={styles.selectionActions}>{children}</span>
    </div>
  )
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()

/** A person (round, initials) or a document (square, icon), with a second line. */
export function Who({ name, sub, icon }: { name: string; sub?: ReactNode; icon?: LucideIcon }) {
  return (
    <span className={styles.who}>
      <span className={cn(styles.whoMark, icon && styles.whoSquare)} aria-hidden="true">
        {icon ? <Icon icon={icon} size={18} /> : initials(name)}
      </span>
      <TwoLine main={name} sub={sub} />
    </span>
  )
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string; icon?: LucideIcon; count?: number }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className={styles.segmented} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.segment}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.icon && <Icon icon={option.icon} size={16} />}
          {option.label}
          {!!option.count && <b className={styles.tabCount}>{option.count.toLocaleString()}</b>}
        </button>
      ))}
    </div>
  )
}

export function TextButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className={styles.textButton} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}
