import { useEffect } from 'react'
import { ChevronLeft, ChevronRight, CircleCheck } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { BlankPanel, LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { DetailPage } from '@/features/console/Detail'
import { useAuth } from '@/lib/auth/AuthProvider'
import { MATCH_BAND_LABELS } from './constants'
import { useImportBatch } from './hooks'
import { DecisionBadge, MatchEvidence } from './MatchDecision'
import { isFlagged, rowPerson } from './matches'
import { ResolveRowControls } from './ResolveRowControls'
import styles from '@/features/console/console.module.css'

/**
 * An upload's matches one at a time, opening on the first to decide (FR-DUP-05/09). The row
 * is in the URL so it can be linked to. The arrow keys move; no key ever decides, because a
 * decision is an audited statement about who someone is.
 */
export function AdjudicateQueuePage() {
  const { id } = useParams<{ id: string }>()
  const { hasPermission } = useAuth()
  const canView = hasPermission('beneficiary.view')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data: batch, isLoading, refetch } = useImportBatch(id, canView)

  const flagged = (batch?.rows ?? []).filter(isFlagged)
  const asked = flagged.findIndex((row) => row.row_number === Number(params.get('row')))
  const index = asked >= 0 ? asked : Math.max(0, flagged.findIndex((row) => !row.resolution))
  const row = flagged[index]
  const previous = flagged[index - 1]?.row_number
  const next = flagged[index + 1]?.row_number

  const go = (rowNumber: number | undefined) => {
    if (rowNumber !== undefined) setParams({ row: String(rowNumber) }, { replace: true })
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((event.target as HTMLElement | null)?.tagName ?? '')) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.key === 'ArrowLeft' ? previous : event.key === 'ArrowRight' ? next : undefined
      if (target === undefined) return
      event.preventDefault()
      setParams({ row: String(target) }, { replace: true })
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [previous, next, setParams])

  if (!canView) return <NoAccess>You do not have permission to view uploads</NoAccess>
  if (isLoading) return <Loading label="Loading matches" />
  if (!batch) return <LoadError what="this upload" onRetry={() => void refetch()} />

  if (!row) {
    return (
      <BlankPanel
        icon={CircleCheck}
        title="Nothing to decide"
        action={
          <Button variant="tertiary" onClick={() => navigate(`/imports/${batch.id}`)}>
            Back to the upload
          </Button>
        }
      />
    )
  }

  const decided = flagged.filter(({ resolution }) => resolution).length
  const nextToDecide = flagged.slice(index + 1).find(({ resolution }) => !resolution)?.row_number ?? next

  return (
    <DetailPage
      title={rowPerson(row)}
      back={{ label: batch.original_filename, to: `/imports/${batch.id}` }}
      badges={
        <>
          <Badge variant={statusVariant(`match.${row.match.band}`)}>{MATCH_BAND_LABELS[row.match.band]}</Badge>
          {row.resolution && <DecisionBadge row={row} />}
        </>
      }
      sub={`Row ${row.row_number}. ${index + 1} of ${flagged.length}, ${decided} decided`}
      actions={
        <>
          <Button variant="tertiary" leftIcon={ChevronLeft} disabled={previous === undefined} onClick={() => go(previous)}>
            Previous
          </Button>
          <Button variant="tertiary" rightIcon={ChevronRight} disabled={next === undefined} onClick={() => go(next)}>
            Next
          </Button>
        </>
      }
    >
      <div className={`${styles.grid} ${styles.top}`}>
        <Panel title="Existing record">
          <MatchEvidence row={row} thresholds={batch.matching_thresholds} />
        </Panel>
        <Panel title="Decision">
          {batch.status === 'preview_ready' ? (
            <ResolveRowControls
              key={row.row_number}
              batchId={batch.id}
              row={row}
              canResolve={hasPermission('beneficiary.create')}
              onResolved={() => go(nextToDecide)}
            />
          ) : (
            <p>This upload is closed</p>
          )}
        </Panel>
      </div>
    </DetailPage>
  )
}
