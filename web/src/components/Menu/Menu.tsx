import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { LucideIcon } from 'lucide-react'
import { MoreHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Button } from '@/components/Button/Button'
import type { ButtonVariant } from '@/components/Button/Button'
import { Icon } from '@/components/Icon/Icon'
import styles from './Menu.module.css'

export interface MenuAction {
  label: string
  onSelect: () => void
  icon?: LucideIcon
  danger?: boolean
  disabled?: boolean
}

export interface MenuProps {
  /** Accessible label for the trigger (e.g. "Actions for Amina Bello"). */
  label: string
  actions: MenuAction[]
  /** Open from a labelled button instead of the three-dot one. */
  button?: { text: string; icon?: LucideIcon; variant?: ButtonVariant }
}

const ITEM_HEIGHT = 38

/**
 * Overflow action menu (DESIGN.md §5.4) — closes on select, Esc, outside click, scroll.
 *
 * The list is placed against the viewport, not the trigger's parent: tables scroll
 * sideways, and a menu positioned inside one was cut off on the last rows.
 */
export function Menu({ label, actions, button }: MenuProps) {
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const open = place !== null
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const close = () => setPlace(null)

  function toggle() {
    const box = wrapRef.current?.getBoundingClientRect()
    if (open || !box) return close()
    const below = box.bottom + actions.length * ITEM_HEIGHT + 16 < window.innerHeight
    setPlace({
      right: Math.max(8, document.documentElement.clientWidth - box.right),
      ...(below ? { top: box.bottom + 4 } : { bottom: window.innerHeight - box.top + 4 }),
    })
  }

  useEffect(() => {
    if (!open) return
    function onDocClick(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setPlace(null)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setPlace(null)
      wrapRef.current?.querySelector('button')?.focus()
    }
    const onMove = () => setPlace(null)
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [open])

  function onMenuKeyDown(event: React.KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const index = items.indexOf(document.activeElement as HTMLElement)
    const dir = event.key === 'ArrowDown' ? 1 : -1
    const next = items[(index + dir + items.length) % items.length]
    next?.focus()
  }

  return (
    <div className={styles.wrap} ref={wrapRef}>
      {button ? (
        <Button variant={button.variant} leftIcon={button.icon} aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
          {button.text}
        </Button>
      ) : (
        <button
          type="button"
          className={styles.trigger}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={label}
          onClick={toggle}
        >
          <Icon icon={MoreHorizontal} size={18} />
        </button>
      )}
      {open && (
        <div className={styles.menu} style={place} role="menu" aria-label={label} ref={menuRef} onKeyDown={onMenuKeyDown}>
          {actions.map((action, index) => (
            <button
              key={`${action.label}-${index}`}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={action.disabled}
              className={cn(styles.item, action.danger && styles.danger)}
              onClick={() => {
                close()
                action.onSelect()
              }}
            >
              {action.icon && <Icon icon={action.icon} size={16} />}
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
