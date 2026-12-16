import { Package } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Muted, Panel, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { formatNaira } from '@/lib/utils/money'
import { BENEFIT_STATUS_LABELS, benefitName } from './constants'
import { useBeneficiaryLedger, useBenefitFlags, useReviewFlag } from './hooks'
import type { Benefit } from './types'
import styles from '@/features/console/console.module.css'

const COLUMNS: Column<Benefit>[] = [
  {
    key: 'benefit',
    header: 'Benefit',
    render: (b) => (
      <TwoLine main={benefitName(b.benefit_type)} sub={b.quantity && `${Number(b.quantity)} ${b.unit ?? ''}`} />
    ),
  },
  { key: 'programme', header: 'Programme', render: (b) => b.programme_name ?? <Muted>Not available</Muted> },
  { key: 'mda', header: 'Delivered by', render: (b) => b.mda?.name ?? <Muted>Not available</Muted> },
  { key: 'date', header: 'Delivered', render: (b) => formatDay(b.delivery_date) },
  {
    key: 'value',
    header: 'Value',
    align: 'right',
    render: (b) => (b.monetary_value == null ? <Muted>Not set</Muted> : formatNaira(b.monetary_value)),
  },
  {
    key: 'status',
    header: 'Status',
    render: (b) => <Badge variant={statusVariant(`benefit.${b.status}`)}>{BENEFIT_STATUS_LABELS[b.status] ?? b.status}</Badge>,
  },
]

/** Everything one person received, from every agency (FR-BEN-01), and what may have been given twice. */
export function BenefitsPanel({ beneficiaryId }: { beneficiaryId: string }) {
  const { hasPermission } = useAuth()
  const ledger = useBeneficiaryLedger(beneficiaryId)
  const flags = useBenefitFlags({ beneficiary_id: beneficiaryId, status: 'open' })
  const review = useReviewFlag()

  if (!ledger.isLoading && !ledger.data) return <LoadError what="benefits" onRetry={() => void ledger.refetch()} />

  return (
    <div className={styles.stack}>
      {(flags.data ?? []).length > 0 && (
        <Panel title="Possible double benefits">
          <ul className={styles.rows}>
            {flags.data!.map((flag) => (
              <li key={flag.id} className={styles.line}>
                <TwoLine main={benefitName(flag.benefit_type)} sub={flag.reason} />
                {hasPermission('benefit.approve') && (
                  <span className={styles.actions}>
                    <Button
                      size="sm"
                      variant="tertiary"
                      disabled={review.isPending}
                      onClick={() => review.mutate({ id: flag.id, status: 'dismissed' })}
                    >
                      Not a problem
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={review.isPending}
                      onClick={() => review.mutate({ id: flag.id, status: 'confirmed' })}
                    >
                      Confirm
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div>
        <ListTable
          caption="Benefits received"
          columns={COLUMNS}
          rows={ledger.data?.items ?? []}
          getRowId={(b) => b.id}
          loading={ledger.isLoading}
          empty={<Blank icon={Package} title="No benefits recorded yet" />}
        />
      </div>
    </div>
  )
}
