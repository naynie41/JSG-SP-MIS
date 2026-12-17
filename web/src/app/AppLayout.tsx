import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { Spinner } from '@/components/Spinner/Spinner'
import { SideNav } from '@/components/SideNav/SideNav'
import type { NavSection } from '@/components/SideNav/SideNav'
import { TopBar } from '@/components/TopBar/TopBar'
import { Icon } from '@/components/Icon/Icon'
import { NotificationBell } from '@/features/notifications/NotificationBell'
import { consoleSection } from '@/features/console/consoles'
import { workspaceIdentity } from '@/features/mda/workspaceIdentity'
import { useAuth } from '@/lib/auth/AuthProvider'
import { navSectionsFor } from './nav'
import styles from './AppLayout.module.css'

/** Pages opened from the gear or an address, not from the rail. */
const OFF_RAIL_LABELS: Record<string, string> = {
  '/admin/settings': 'Settings',
  '/settings': 'Settings',
  '/mdas': 'MDAs',
}

/** The administrator's own settings sit beside the platform's; everyone else's are the account page. */
const settingsRoute = (roleKey: string) => (roleKey === 'system_administrator' ? '/admin/settings' : '/settings')

/** Authenticated shell: forest rail (permission-filtered) + top bar + content. */
export function AppLayout() {
  const { user, logout, hasPermission } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  const roleKey = user?.role?.key ?? ''

  // Nav rail: role- + permission-filtered (see navSectionsFor). UX-only — the server
  // is the security boundary.
  const sections: NavSection[] = useMemo(() => navSectionsFor(roleKey, hasPermission), [hasPermission, roleKey])

  // A reader stays in their console when a record opens at an address other roles share.
  const section = consoleSection(roleKey, location.pathname)
  const path = section ?? location.pathname

  const currentLabel = useMemo(() => {
    const item = OFF_RAIL_LABELS[path] ?? sections.flatMap((group) => group.items).find((entry) => entry.to === path)?.label
    if (item) return item
    const segment = path.split('/').filter(Boolean)[0]
    if (!segment) return 'JIG-SPOTS'
    return segment.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
  }, [path, sections])

  // A client-side route change replaces the whole page silently: no document
  // load, so assistive tech announces nothing and focus stays on the nav link
  // that was activated. Announce the new page and move focus to <main>, but not
  // on first render — that would fight the browser's own initial focus.
  const isFirstRender = useRef(true)
  const mainRef = useRef<HTMLElement>(null)
  const [routeAnnouncement, setRouteAnnouncement] = useState('')

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    setRouteAnnouncement(`${currentLabel} page loaded`)
    // Left to itself, focusing scrolls the first line of the page under the fixed top bar.
    mainRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [location.pathname, currentLabel])

  // A console page is named in the top bar, so it starts with its content. A record's page has
  // its own name as the h1, so there the bar only says where in the console it belongs.
  const PageTitle = section === location.pathname || location.pathname === '/settings' ? 'h1' : 'p'

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className={styles.shell}>
      <a href="#main-content" className={styles.skipLink}>
        Skip to content
      </a>
      <SideNav
        sections={sections}
        current={section}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        footer={
          <button type="button" className={styles.logout} onClick={handleLogout}>
            <Icon icon={LogOut} size={18} />
            Sign out
          </button>
        }
      />

      <div className={styles.main}>
        <TopBar
          left={<PageTitle className={styles.pageTitle}>{currentLabel}</PageTitle>}
          userName={user?.name ?? 'User'}
          userRole={workspaceIdentity(user).roleName}
          userMda={user?.mda?.name}
          notifications={<NotificationBell />}
          onOpenMenu={() => setDrawerOpen(true)}
          onOpenSettings={() => navigate(settingsRoute(roleKey))}
        />
        <main id="main-content" ref={mainRef} tabIndex={-1} className={styles.content}>
          {/* Route chunks load on demand (see App.tsx). The boundary sits here rather
              than around the router so the rail and top bar stay put — the reader
              keeps their place instead of watching the whole shell blink. */}
          <Suspense
            fallback={
              <div className={styles.routeLoading}>
                <Spinner size={26} label="Loading page" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
        {/* Route-change announcer. Separate from the toast region so a
            navigation never competes with an action confirmation. */}
        <p className="sr-only" role="status" aria-live="polite">
          {routeAnnouncement}
        </p>
      </div>
    </div>
  )
}
