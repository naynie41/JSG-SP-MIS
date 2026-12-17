import { createContext, useContext, useEffect, useId, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { cn } from '@/lib/utils/cn'
import styles from './Console.module.css'

export interface PageTab {
  id: string
  label: string
  content: ReactNode
  disabled?: boolean
  /** Work waiting in this tab; nothing shows at zero. */
  count?: number
}

interface PageProps {
  /** Names the tab list for assistive tech; the visible title lives in the top bar. */
  label: string
  tabs: PageTab[]
  /** `side` stacks the tabs in a left column (Settings). */
  layout?: 'top' | 'side'
}

/** Where the open tab's actions go. Undefined outside a Page; null until the slot mounts. */
const ActionSlot = createContext<HTMLElement | null | undefined>(undefined)

/**
 * A console page: tabs on the left, the open tab's actions on the right.
 *
 * The open tab is in the URL (`?tab=`), so a tab can be linked to, refreshed and
 * reached with the back button. An unknown or disabled id falls back to the first tab.
 */
export function Page({ label, tabs, layout = 'top' }: PageProps) {
  const id = useId()
  const [params, setParams] = useSearchParams()
  const [slot, setSlot] = useState<HTMLElement | null>(null)

  const active = tabs.find((tab) => tab.id === params.get('tab') && !tab.disabled) ?? tabs[0]
  const open = (tab: PageTab) => setParams(tab === tabs[0] ? {} : { tab: tab.id })

  // On a phone the tabs scroll sideways; keep the open one in sight.
  useEffect(() => {
    document.getElementById(`${id}-${active.id}`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [id, active.id])

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const enabled = tabs.filter((tab) => !tab.disabled)
    const next = enabled[(enabled.indexOf(active) + step + enabled.length) % enabled.length]
    open(next)
    document.getElementById(`${id}-${next.id}`)?.focus()
  }

  const tablist = (
    <div
      role="tablist"
      aria-label={label}
      aria-orientation={layout === 'side' ? 'vertical' : undefined}
      className={layout === 'side' ? styles.sideTabs : styles.tabs}
      onKeyDown={onKeyDown}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={`${id}-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={tab === active}
          aria-controls={`${id}-panel`}
          tabIndex={tab === active ? 0 : -1}
          disabled={tab.disabled}
          className={styles.tab}
          onClick={() => open(tab)}
        >
          {tab.label}
          {!!tab.count && <b className={styles.tabCount}>{tab.count.toLocaleString()}</b>}
        </button>
      ))}
    </div>
  )

  const panel = (
    <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${active.id}`}>
      {active.content}
    </div>
  )

  return (
    <ActionSlot.Provider value={layout === 'side' ? undefined : slot}>
      {layout === 'side' ? (
        <div className={styles.side}>
          {tablist}
          {panel}
        </div>
      ) : (
        <>
          <div className={styles.head}>
            {tablist}
            <div ref={setSlot} className={styles.actions} />
          </div>
          {panel}
        </>
      )}
    </ActionSlot.Provider>
  )
}

/**
 * The buttons a list owns ("New user"), placed in the page head beside the tabs. The list
 * keeps the button next to the dialog it opens, and still works outside a console page,
 * where they simply render above it.
 */
export function PageActions({ children }: { children: ReactNode }) {
  const slot = useContext(ActionSlot)
  if (slot === undefined) return <div className={cn(styles.head, styles.actions)}>{children}</div>
  return slot && createPortal(children, slot)
}
