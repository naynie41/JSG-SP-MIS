import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Icon } from '@/components/Icon/Icon'
import { formatDay } from '@/lib/utils/datetime'
import { useExecutive } from './context'
import { describeFilter } from './filter'
import { buildSlides } from './slides'
import styles from './briefing.module.css'

/** The figures as a full-screen presentation, for a meeting room screen. Mounted while it is open. */
export function Briefing({ onClose }: { onClose: () => void }) {
  const { model, filter, filtered, options } = useExecutive()
  const slides = useMemo(() => buildSlides(model), [model])
  const [asked, setAsked] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  // Read while rendering, before the dialog takes focus, so closing can hand it back.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)

  // A refresh while presenting can leave a slide out, so the position is held in range.
  const last = slides.length - 1
  const index = Math.min(asked, last)
  const go = (to: number) => setAsked(Math.max(0, Math.min(last, to)))

  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const element = dialog.current
    if (element?.showModal) element.showModal()
    else element?.setAttribute('open', '')
    element?.focus()
    // Full screen is a courtesy: a browser that refuses it still shows the presentation.
    document.documentElement.requestFullscreen?.().catch(() => {})

    let wasFull = false
    const onChange = () => {
      if (document.fullscreenElement) wasFull = true
      else if (wasFull) close.current()
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      if (document.fullscreenElement) void document.exitFullscreen()
      opener?.focus()
    }
  }, [opener])

  function onKeyDown(event: KeyboardEvent) {
    const to = {
      ArrowRight: index + 1,
      PageDown: index + 1,
      ArrowLeft: index - 1,
      PageUp: index - 1,
      Home: 0,
      End: last,
    }[event.key]
    if (to !== undefined) {
      event.preventDefault()
      go(to)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    }
  }

  const sections = [...new Set(slides.map((slide) => slide.section))].map((name) => ({
    name,
    first: slides.findIndex((slide) => slide.section === name),
    count: slides.filter((slide) => slide.section === name).length,
  }))

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className={styles.deck}
      aria-label="Presentation"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className={styles.top}>
        <img src="/brand/jigawa-logo.png" width={44} height={44} alt="" />
        <strong>Social protection in Jigawa</strong>
        <span>
          {filtered && `${describeFilter(filter, options)} · `}
          {formatDay(model.updated)}
        </span>
      </header>

      <div key={index} className={styles.slide}>
        {slides[index].body}
      </div>

      <footer className={styles.bottom}>
        <nav className={styles.sections} aria-label="Sections">
          {sections.map(({ name, first, count }) => (
            <button
              key={name}
              type="button"
              style={{ flexGrow: count }}
              aria-label={name}
              aria-current={slides[index].section === name ? 'true' : undefined}
              onClick={() => go(first)}
            >
              <span>{name}</span>
              <i aria-hidden="true">
                {Array.from({ length: count }, (_, step) => (
                  <b key={step} data-on={first + step === index || undefined} />
                ))}
              </i>
            </button>
          ))}
        </nav>
        <p role="status">
          {index + 1} of {slides.length}
        </p>
        {/* aria-disabled rather than disabled: a disabled button drops focus, and the arrow keys with it. */}
        <button type="button" className={styles.move} aria-label="Previous" aria-disabled={index === 0} onClick={() => go(index - 1)}>
          <Icon icon={ChevronLeft} size={22} />
        </button>
        <button type="button" className={styles.move} aria-label="Next" aria-disabled={index === last} onClick={() => go(index + 1)}>
          <Icon icon={ChevronRight} size={22} />
        </button>
        <button type="button" className={styles.move} aria-label="End presentation" onClick={onClose}>
          <Icon icon={X} size={22} />
        </button>
      </footer>
    </dialog>
  )
}
