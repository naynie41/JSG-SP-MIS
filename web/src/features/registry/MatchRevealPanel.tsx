import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { benefitName } from '@/features/benefits/constants'
import { formatDay } from '@/lib/utils/datetime'
import { formatNaira } from '@/lib/utils/money'
import { plural, sentence } from '@/lib/utils/text'
import { Facts } from '@/features/console/Detail'
import { REGISTRATION_SOURCE_LABELS, titleCase } from './constants'
import type { MatchReveal } from './types'
import styles from './match.module.css'

/** What this person already received. A null value means it may not be seen, which is not zero. */
function received({ count, total_value, types, last_delivery_date }: NonNullable<MatchReveal['benefits']['summary']>) {
  return [
    plural(count, 'delivery', 'deliveries'),
    total_value !== null && `${formatNaira(total_value)} delivered`,
    types.map(benefitName).join(', '),
    last_delivery_date && `last on ${formatDay(last_delivery_date)}`,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * The little that may be seen of another agency's person (FR-DUP-04): name, owner, source,
 * registration date, place and status. Never the full profile.
 */
export function MatchRevealPanel({ reveal, sameFile = false }: { reveal: MatchReveal; sameFile?: boolean }) {
  const { summary } = reveal.benefits

  return (
    <>
      <div className={styles.head}>
        <strong>{reveal.full_name}</strong>
        <Badge variant={statusVariant(reveal.status)}>{sentence(reveal.status)}</Badge>
        {sameFile && <p className={styles.quiet}>An earlier row in the same file</p>}
      </div>
      <Facts
        items={[
          { label: 'Belongs to', value: reveal.owner_mda?.name },
          { label: 'Registered', value: reveal.registration_date && formatDay(reveal.registration_date) },
          {
            label: 'Source',
            value: REGISTRATION_SOURCE_LABELS[reveal.registration_source] ?? reveal.registration_source,
          },
          { label: 'LGA and ward', value: [reveal.lga && titleCase(reveal.lga), reveal.ward].filter(Boolean).join(', ') },
          ...(reveal.programmes.length > 0 ? [{ label: 'Programmes', value: reveal.programmes.length.toString() }] : []),
          ...(summary && summary.count > 0 ? [{ label: 'Already received', value: received(summary) }] : []),
        ]}
      />
    </>
  )
}
