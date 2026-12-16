import { Badge } from '@/components/Badge/Badge'
import type { BadgeVariant } from '@/components/Badge/Badge'
import { GENDER_LABELS, MATCH_FIELD_LABELS, titleCase } from './constants'
import type { ComparisonVerdict, FieldComparison, ImportRow } from './types'
import styles from './match.module.css'

interface MatchComparisonProps {
  /** The officer's own row, shown in full. */
  preview: ImportRow['preview']
  /** The server's verdict per field. The existing record's values are never sent. */
  comparison: FieldComparison[]
}

const COMPARED: Partial<Record<ComparisonVerdict, { label: string; variant: BadgeVariant }>> = {
  exact: { label: 'Same', variant: 'success' },
  near: { label: 'Similar', variant: 'warning' },
  differs: { label: 'Different', variant: 'danger' },
}

const NOT_COMPARED: Partial<Record<ComparisonVerdict, string>> = {
  absent_incoming: 'Not in your file',
  absent_existing: 'Not on their record',
  absent_both: 'On neither',
}

function incomingValue(preview: ImportRow['preview'], field: string): string | null {
  // The matcher scores the full name; the row keeps its parts.
  if (field === 'full_name') return [preview.first_name, preview.last_name].filter(Boolean).join(' ') || null
  const value = (preview as unknown as Record<string, string | null>)[field]
  if (!value) return null
  if (field === 'gender') return GENDER_LABELS[value] ?? value
  return field === 'lga' ? titleCase(value) : value
}

/**
 * Which fields agree (FR-DUP-09). Another agency's NIN, BVN, phone and date of birth are
 * withheld from a match (FR-DUP-04), so their side is only ever "same" or "different".
 */
export function MatchComparison({ preview, comparison }: MatchComparisonProps) {
  if (comparison.length === 0) return <p className={styles.quiet}>Upload the file again to see which fields match</p>

  return (
    <div className={styles.scroll}>
      <table className={styles.comparison}>
        <caption className="sr-only">Your row compared with the existing record</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Field</span>
            </th>
            <th scope="col">In your file</th>
            <th scope="col">Existing record</th>
          </tr>
        </thead>
        <tbody>
          {comparison.map(({ field, verdict }) => {
            const compared = COMPARED[verdict]
            return (
              <tr key={field}>
                <th scope="row">{MATCH_FIELD_LABELS[field] ?? field}</th>
                <td>{incomingValue(preview, field) ?? <span className={styles.quiet}>Missing</span>}</td>
                <td>
                  {compared ? (
                    <Badge variant={compared.variant}>{compared.label}</Badge>
                  ) : (
                    <span className={styles.quiet}>{NOT_COMPARED[verdict]}</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
