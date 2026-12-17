import { GraduationCap } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { LoadError, Loading, Panel } from '@/components/Console'
import { Clear } from '@/features/console/Overview'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { useGraduationEvents } from './hooks'
import styles from '@/features/console/console.module.css'

/**
 * Who has graduated from a programme, when, on which criteria and who decided (FR-GRD-02).
 * The record is permanent: graduating never removes the person or their deliveries.
 */
export function GraduationHistoryCard({ programmeId }: { programmeId: string }) {
  const { hasPermission } = useAuth()
  const canView = hasPermission('graduation.view')
  const { data, isLoading, refetch } = useGraduationEvents(programmeId, canView)

  if (!canView) return null
  if (!isLoading && !data) return <LoadError what="graduations" onRetry={() => void refetch()} />

  return (
    <Panel title="Graduated">
      {isLoading ? (
        <Loading label="Loading graduations" />
      ) : data?.items.length === 0 ? (
        <Clear icon={GraduationCap}>No one has graduated yet</Clear>
      ) : (
        <ul className={styles.rows}>
          {data?.items.map((event) => (
            <li key={event.id} className={styles.change}>
              <span>
                {event.subject?.name ?? 'Name not available'}{' '}
                {event.subject?.type === 'household' && <Badge variant="neutral">Household</Badge>}
              </span>
              <time dateTime={event.graduated_at ?? undefined}>{formatDay(event.graduated_at)}</time>
              <small>
                {[event.criteria_name, event.decided_by_name && `decided by ${event.decided_by_name}`]
                  .filter(Boolean)
                  .join(', ')}
              </small>
              {event.reason && <small className={styles.full}>{event.reason}</small>}
            </li>
          ))}
        </ul>
      )}
      <p className={`${styles.note} ${styles.below}`}>Graduating never removes the person or their delivery history</p>
    </Panel>
  )
}
