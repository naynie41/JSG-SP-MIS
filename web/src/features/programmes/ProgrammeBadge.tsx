import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { sentence } from '@/lib/utils/text'
import type { Programme } from './types'

/**
 * While a decision is open it is the only status worth showing: whatever the delivery
 * status says, nothing can happen under the programme yet (Decisions §10).
 */
export function ProgrammeBadge({ programme }: { programme: Programme }) {
  if (programme.approval_status === 'approved') {
    return <Badge variant={statusVariant(`programme.${programme.status}`)}>{sentence(programme.status)}</Badge>
  }
  return (
    <Badge variant={statusVariant(`approval.${programme.approval_status}`)}>
      {programme.approval_status === 'pending' ? 'Waiting for approval' : 'Sent back'}
    </Badge>
  )
}
