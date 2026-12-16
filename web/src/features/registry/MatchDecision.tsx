import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Modal } from '@/components/Modal/Modal'
import { formatDay } from '@/lib/utils/datetime'
import { RESOLUTION_LABELS } from './constants'
import { MatchComparison } from './MatchComparison'
import { MatchRevealPanel } from './MatchRevealPanel'
import { MatchStrengthBand } from './MatchStrengthBand'
import { ResolveRowControls } from './ResolveRowControls'
import { rowPerson } from './matches'
import type { ImportRow } from './types'
import styles from './match.module.css'

type Thresholds = { review: number; auto_accept: number | null } | null | undefined

/** Every record a row matched, and which fields agree. */
export function MatchEvidence({ row, thresholds }: { row: ImportRow; thresholds: Thresholds }) {
  const found = row.match.candidates.filter((candidate) => candidate.reveal)
  if (found.length === 0) return <p className={styles.quiet}>The existing record is no longer available</p>

  return (
    <div>
      {found.map((candidate, index) => (
        <section key={candidate.reveal!.id ?? index} className={styles.evidence}>
          <MatchRevealPanel reveal={candidate.reveal!} sameFile={candidate.type !== 'registry'} />
          <MatchStrengthBand
            score={candidate.score}
            thresholds={thresholds}
            deterministic={candidate.stage === 'deterministic'}
          />
          <MatchComparison preview={row.preview} comparison={candidate.comparison ?? []} />
        </section>
      ))}
    </div>
  )
}

export function DecisionBadge({ row }: { row: ImportRow }) {
  if (!row.resolution) return <Badge variant="warning">To decide</Badge>
  return <Badge variant={statusVariant(`resolution.${row.resolution}`)}>{RESOLUTION_LABELS[row.resolution]}</Badge>
}

/** One flagged row: the evidence, then the choice, or the decision once its upload has closed. */
export function MatchDialog({
  batchId,
  row,
  thresholds,
  open,
  canResolve,
  onClose,
}: {
  batchId: string
  row: ImportRow
  thresholds: Thresholds
  /** The upload still takes decisions. */
  open: boolean
  canResolve: boolean
  onClose: () => void
}) {
  const title = !open
    ? rowPerson(row)
    : row.match.band === 'exact'
      ? `${rowPerson(row)} is already registered`
      : `Is this the same person as ${rowPerson(row)}?`

  return (
    <Modal open wide onClose={onClose} title={title}>
      <div className={styles.dialog}>
        <MatchEvidence row={row} thresholds={thresholds} />
        {open ? (
          <ResolveRowControls batchId={batchId} row={row} canResolve={canResolve} onResolved={onClose} />
        ) : (
          <div className={styles.head}>
            {row.resolution ? <DecisionBadge row={row} /> : <Badge>Upload closed before a decision</Badge>}
            {row.resolved_at && <span className={styles.quiet}>{formatDay(row.resolved_at)}</span>}
            {row.resolution_note && <p>{row.resolution_note}</p>}
          </div>
        )}
      </div>
    </Modal>
  )
}
