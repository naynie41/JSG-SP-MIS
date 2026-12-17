import { Outlet } from 'react-router-dom'
import { NoAccess } from '@/components/Console'
import { useAuth } from '@/lib/auth/AuthProvider'
import styles from '@/features/console/console.module.css'

/**
 * System Administrator console shell. Its pages are listed in app/nav.ts; Settings, which
 * holds the audit log, opens from the account menu.
 *
 * This guard is UX only — every admin endpoint is gated server-side by
 * `role:system_administrator` (SECURITY.md §3: the server is the security boundary).
 * The console is a single ROLE, not a new scope tier.
 */
export function AdminLayout() {
  const { user } = useAuth()

  if (user?.role?.key !== 'system_administrator') {
    return <NoAccess>The administration console is available to System Administrators only.</NoAccess>
  }

  return (
    <div className={styles.console}>
      <Outlet />
    </div>
  )
}
