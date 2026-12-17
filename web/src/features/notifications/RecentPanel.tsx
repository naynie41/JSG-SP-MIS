import { Bell } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LoadError, Loading, Panel } from '@/components/Console'
import { Clear } from '@/features/console/Overview'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { useNotifications } from './hooks'
import { linkFor } from './links'
import styles from '@/features/console/console.module.css'

/** The reader's latest notifications, each leading to what it is about. */
export function RecentPanel() {
  const { user } = useAuth()
  const { data, isLoading, refetch } = useNotifications(true)
  const recent = (data?.items ?? []).slice(0, 4)

  return (
    <Panel title="Recent activity">
      {isLoading ? (
        <Loading label="Loading recent activity" />
      ) : !data ? (
        <LoadError what="recent activity" onRetry={() => void refetch()} />
      ) : recent.length === 0 ? (
        <Clear icon={Bell}>Nothing yet</Clear>
      ) : (
        <ul className={styles.rows}>
          {recent.map((item) => {
            const to = linkFor(item, user?.role?.key)
            return (
              <li key={item.id} className={styles.change}>
                <span>{to ? <Link to={to}>{item.subject}</Link> : item.subject}</span>
                <time dateTime={item.created_at ?? undefined}>{formatDay(item.created_at)}</time>
                <small>{item.body}</small>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
