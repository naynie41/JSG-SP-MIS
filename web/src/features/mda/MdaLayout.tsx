import { Outlet } from 'react-router-dom'
import { NoAccess } from '@/components/Console'
import { useAuth } from '@/lib/auth/AuthProvider'
import { isMdaRole } from './roles'
import styles from '@/features/console/console.module.css'

/**
 * The MDA console shell. The guard is a courtesy: every endpoint behind these pages checks
 * permission and MDA scope on the server (SECURITY.md §3).
 */
export function MdaLayout() {
  const { user } = useAuth()

  if (!isMdaRole(user?.role?.key)) {
    // The reader is not in this workspace, so their own organisation is not named.
    return <NoAccess>This workspace is for agency administrators</NoAccess>
  }

  return (
    <div className={styles.console}>
      <Outlet />
    </div>
  )
}
