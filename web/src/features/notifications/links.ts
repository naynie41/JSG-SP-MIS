import { consoleBase, consolePage } from '@/features/console/consoles'
import { isMdaRole } from '@/features/mda/roles'
import type { AppNotification } from './types'

/**
 * Where a notification should take the reader, or null to leave it in the panel.
 *
 * `related.type` is the backend morph alias (`Str::snake(class_basename(...))`) and
 * `notification.type` is the event key. Both matter: the related MODEL says which record, the
 * event TYPE says which page. A duplicate alert and an import result both relate to an
 * `import_batch` but are different work.
 *
 * Record pages are shared; everything else is a page of the reader's own console. This is
 * presentation only: every destination checks permission and scope again on arrival.
 */
export function linkFor(notification: AppNotification, roleKey?: string | null): string | null {
  const isMda = isMdaRole(roleKey)
  const relatedType = notification.related?.type ?? ''
  const id = notification.related?.id

  if (relatedType === 'import_batch') {
    if (notification.type === 'import.duplicates_surfaced') {
      if (isMda) return '/mda/duplicate-resolution'
      if (id) return `/imports/${id}/adjudicate`
    }
    return id ? `/imports/${id}` : (consolePage(roleKey, 'beneficiaries') ?? null)
  }

  if (!id) return null

  switch (relatedType) {
    case 'referral':
      return `/referrals/${id}`
    case 'grievance':
      return `/grievances/${id}`
    case 'beneficiary':
      return `/beneficiaries/${id}`
    // Only the two agencies concerned are told, and only they have a list to answer from.
    case 'service_request':
    case 'ownership_transfer_request':
      return isMda ? '/mda/service-delivery?tab=service-requests' : null
    case 'report_run': {
      const base = consoleBase(roleKey)
      return base === '/mda' || base === '/oversight' || base === '/admin' ? `${base}/reports?tab=history` : null
    }
    // An announcement has no related record: the message is the whole of it.
    default:
      return null
  }
}
