import { LoadError, Loading, Page, Panel } from '@/components/Console'
import { Toggle } from '@/components/Field/Toggle'
import { ChangePasswordPanel } from '@/features/auth/ChangePasswordPanel'
import { Pairs } from '@/features/console/Detail'
import { useNotificationPreferences, useUpdateNotificationPreferences } from '@/features/notifications/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime } from '@/lib/utils/datetime'
import { useWorkspaceIdentity } from './workspaceIdentity'
import styles from '@/features/console/console.module.css'

/** Read only: no MDA role may write a user record, so there is nothing here to edit. */
function AccountPanel() {
  const { user } = useAuth()
  const identity = useWorkspaceIdentity()

  return (
    <Panel title="Your account">
      <Pairs
        items={[
          ['Name', user?.name ?? ''],
          ['Email', user?.email ?? ''],
          ['Role', identity.roleName],
          [identity.orgLabel, user?.mda?.name ?? 'Not set'],
          ['Last sign-in', formatDateTime(user?.last_login_at, 'Never')],
        ]}
      />
      <p className={`${styles.note} ${styles.below}`}>To change these, ask the System Administrator</p>
    </Panel>
  )
}

function NotificationsPanel() {
  const preferences = useNotificationPreferences()
  const update = useUpdateNotificationPreferences()

  if (preferences.isLoading) return <Loading label="Loading notification settings" />
  if (!preferences.data) {
    return <LoadError what="your notification settings" onRetry={() => void preferences.refetch()} />
  }

  return (
    <Panel title="Notifications">
      <Toggle
        label="Also send my notifications by email"
        checked={preferences.data.email_enabled}
        disabled={update.isPending}
        onChange={(event) => update.mutate(event.target.checked)}
      />
    </Panel>
  )
}

/** The signed-in person's own account, opened from the gear in the top bar. */
export function MdaSettingsPage() {
  return (
    <Page
      label="Settings"
      layout="side"
      tabs={[
        { id: 'account', label: 'Your account', content: <AccountPanel /> },
        { id: 'notifications', label: 'Notifications', content: <NotificationsPanel /> },
        { id: 'password', label: 'Password', content: <ChangePasswordPanel /> },
      ]}
    />
  )
}
