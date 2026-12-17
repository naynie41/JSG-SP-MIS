import { useState } from 'react'
import { useToast } from '@/components/Toast/ToastProvider'
import { plural } from '@/lib/utils/text'
import { useResolveMatch } from './hooks'
import type { ImportRow, ImportRowResolution } from './types'

/** A flagged row and the upload it came from. Lists can span uploads, so the two travel together. */
export interface Match {
  batchId: string
  row: ImportRow
}

export const matchKey = ({ batchId, row }: Match) => `${batchId}:${row.row_number}`

export const isFlagged = (row: ImportRow) => row.match.band !== 'none'

export const rowPerson = (row: ImportRow) =>
  [row.preview.first_name, row.preview.last_name].filter(Boolean).join(' ') || `Row ${row.row_number}`

/** The existing record a row acts on, and which act ownership permits. */
interface ExistingTarget {
  beneficiaryId: string
  resolution: 'link' | 'own'
}

/**
 * The one registered person a row matched, or why many rows cannot be decided at once.
 *
 * Ownership decides the act, not the button: a match on a record this organisation already
 * owns is `own` (deliver to the person already there), one on another agency's record is
 * `link` (ask to serve them). The server refuses a request to serve your own person. More
 * than one match is 'ambiguous': someone has to say which record, so it is never guessed.
 */
export function existingTargetFor(row: ImportRow): ExistingTarget | 'ambiguous' | undefined {
  const candidates = row.match.candidates.filter((candidate) => candidate.type === 'registry' && candidate.reveal?.id)
  if (candidates.length === 0) return undefined
  if (candidates.length > 1) return 'ambiguous'
  return {
    beneficiaryId: candidates[0].reveal!.id!,
    resolution: candidates[0].owned_by_you ? 'own' : 'link',
  }
}

export type BulkDecision = 'serve' | 'new' | 'skip'

const DONE: Record<BulkDecision, string> = { serve: 'served', new: 'registered as new', skip: 'discarded' }

/**
 * Apply one decision to many matches. Each is saved and audited on its own, and anything left
 * undecided is returned so it can stay selected.
 */
export function useDecideMatches() {
  const resolve = useResolveMatch()
  const toast = useToast()
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  async function decide(matches: Match[], decision: BulkDecision, note?: string): Promise<string[]> {
    const ambiguous: string[] = []
    const failed: string[] = []

    for (const [index, match] of matches.entries()) {
      setProgress({ done: index, total: matches.length })
      const target = decision === 'serve' ? existingTargetFor(match.row) : undefined
      if (target === 'ambiguous') {
        ambiguous.push(matchKey(match))
        continue
      }
      if (decision === 'serve' && !target) {
        failed.push(matchKey(match))
        continue
      }
      try {
        const resolution: ImportRowResolution = target?.resolution ?? (decision === 'new' ? 'new' : 'skip')
        await resolve.mutateAsync({
          batchId: match.batchId,
          rowNumber: match.row.row_number,
          input: { resolution, note, beneficiary_id: target?.beneficiaryId },
        })
      } catch {
        failed.push(matchKey(match))
      }
    }
    setProgress(null)

    const left = [...ambiguous, ...failed]
    const saved = matches.length - left.length
    if (left.length === 0) {
      toast.success(`${plural(saved, 'row')} ${DONE[decision]}`)
    } else {
      const reasons = [
        ambiguous.length > 0 && `${ambiguous.length} matched more than one person. Decide those one by one`,
        failed.length > 0 && `${failed.length} could not be saved`,
      ].filter(Boolean)
      toast.error(`${saved} of ${matches.length} saved`, `${reasons.join('. ')}. They are still selected`)
    }
    return left
  }

  return { decide, progress }
}
