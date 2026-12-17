import { Outlet } from 'react-router-dom'
import { NoAccess } from '@/components/Console'
import { useAuth } from '@/lib/auth/AuthProvider'
import { isOversightRole } from './roles'
import styles from '@/features/console/console.module.css'

/**
 * The oversight console shell. The guard is a courtesy: every endpoint behind these pages
 * checks permission and scope on the server (SECURITY.md §3).
 */
export function OversightLayout() {
  const { user } = useAuth()
  if (!isOversightRole(user?.role?.key)) {
    return <NoAccess>This workspace is for SP Coordination and M&amp;E officers</NoAccess>
  }

  return (
    <div className={styles.console}>
      <Outlet />
    </div>
  )
}
