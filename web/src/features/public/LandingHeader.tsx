import { useState } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu as MenuIcon, X } from 'lucide-react'
import { BrandMark, ButtonLink, Icon } from '@/components'
import { LOGIN_PATH } from './landingConfig'
import { NAV_LINKS } from './landingContent'
import styles from './landing.module.css'

/**
 * A public link that is either a landing-page section (`#about`) or a real route.
 *
 * On the landing page a section stays a plain in-page anchor. Anywhere else the same
 * entry becomes a router link to `/#about`, which LandingPage scrolls to on arrival, so
 * the header works the same from every public page. A real route always goes through
 * the router: an <a href="/resources"> would reload the whole application to reach a
 * page the SPA already has.
 */
export function PublicLink({
  to,
  className,
  onClick,
  children,
  ...rest
}: {
  to: string
  className: string
  onClick?: () => void
  children: ReactNode
} & Omit<ComponentPropsWithoutRef<'a'>, 'href' | 'className' | 'onClick' | 'children'>) {
  const { pathname } = useLocation()

  if (to.startsWith('#') && pathname === '/') {
    return (
      <a href={to} className={className} onClick={onClick} {...rest}>
        {children}
      </a>
    )
  }

  return (
    <Link to={to.startsWith('#') ? `/${to}` : to} className={className} onClick={onClick} {...rest}>
      {children}
    </Link>
  )
}

/**
 * The public header: the official-site strip, the wordmark, the section links, and the
 * one action that matters. Always solid forest; the hero beneath it is forest too, so
 * there is nothing to be transparent over.
 */
export function LandingHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname } = useLocation()

  return (
    <header className={styles.header}>
      <div className={styles.govStrip}>
        <div className={styles.wrap}>
          <strong>An official website of the Jigawa State Government</strong>
          <span className={styles.govStripAside}>Social protection · Dutse</span>
        </div>
      </div>

      <div className={styles.headerBar}>
        <div className={styles.headerInner}>
          <PublicLink to="#top" className={styles.wordmark} aria-label="JIG-SPOTS, Jigawa State: home">
            <BrandMark size={40} />
            <span className={styles.wordmarkText}>
              <strong>JIG-SPOTS</strong>
              <span className={styles.wordmarkSub}>Social Protection Operations and Tracking System</span>
            </span>
          </PublicLink>

          <nav className={styles.nav} aria-label="Sections">
            <ul className={styles.navList}>
              {NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <PublicLink
                    to={link.to}
                    className={styles.navLink}
                    aria-current={link.to === pathname ? 'page' : undefined}
                  >
                    {link.label}
                  </PublicLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.headerActions}>
            <ButtonLink to={LOGIN_PATH} size="sm" className={styles.headerLogin}>
              Staff sign in
            </ButtonLink>
            <button
              type="button"
              className={styles.menuButton}
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon icon={menuOpen ? X : MenuIcon} size={20} aria-hidden="true" />
              <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav id="landing-mobile-nav" className={styles.mobileNav} aria-label="Sections">
            <ul>
              {NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <PublicLink to={link.to} className={styles.mobileNavLink} onClick={() => setMenuOpen(false)}>
                    {link.label}
                  </PublicLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </header>
  )
}
