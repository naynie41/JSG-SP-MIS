import { useState } from 'react'
import { Modal } from '@/components/Modal/Modal'
import { Button } from '@/components/Button/Button'
import { Badge } from '@/components/Badge/Badge'
import { DataTable } from '@/components/DataTable/DataTable'
import type { Column } from '@/components/DataTable/DataTable'
import { TextField } from '@/components/Field/TextField'
import { SelectField } from '@/components/Field/SelectField'
import { useDebounced } from '@/lib/hooks/useDebounced'
import { ApiError } from '@/types/api'
import { useBeneficiaries, useHouseholds } from '@/features/registry/hooks'
import { titleCase } from '@/features/registry/constants'
import type { Beneficiary, Household } from '@/features/registry/types'
import { useActivities, useBulkEnroll, useEnroll } from './hooks'
import type { BulkEnrollResult, Enrollment, Programme } from './types'
import formStyles from '@/features/shared/formLayout.module.css'
import styles from './programmes.module.css'

interface EnrollModalProps {
  open: boolean
  onClose: () => void
  programme: Programme
}

type Target = { id: string; label: string; sub: string }

/**
 * Enrol people, or households, into a programme: one or many, from any page of the list.
 * Whether each may join is decided by the server, and its answer is shown (FR-PRG-03).
 */
export function EnrollModal({ open, onClose, programme }: EnrollModalProps) {
  const isIndividual = programme.type === 'individual'
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const search = useDebounced(query)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [activityId, setActivityId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [single, setSingle] = useState<Enrollment | null>(null)
  const [bulk, setBulk] = useState<BulkEnrollResult | null>(null)

  const beneficiaries = useBeneficiaries({ page, search }, open && isIndividual)
  const households = useHouseholds(page, open && !isIndividual)
  const list = isIndividual ? beneficiaries : households
  const activities = useActivities(programme.id, open)
  const enroll = useEnroll(programme.id)
  const bulkEnroll = useBulkEnroll(programme.id)

  const targets: Target[] = isIndividual
    ? (beneficiaries.data?.items ?? []).map((b: Beneficiary) => ({ id: b.id, label: b.full_name, sub: [b.lga && titleCase(b.lga), b.status !== 'active' && titleCase(b.status)].filter(Boolean).join(', ') }))
    : (households.data?.items ?? []).map((h: Household) => ({ id: h.id, label: h.head_name ? `${h.head_name}'s household` : 'Household with no head', sub: h.lga ? titleCase(h.lga) : '' }))

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function submit() {
    setError(null)
    setSingle(null)
    setBulk(null)
    const ids = [...selected]
    const idKey = isIndividual ? 'beneficiary_id' : 'household_id'
    const idsKey = isIndividual ? 'beneficiary_ids' : 'household_ids'
    try {
      if (ids.length === 1) {
        setSingle(await enroll.mutateAsync({ [idKey]: ids[0], activity_id: activityId || undefined }))
      } else {
        setBulk(await bulkEnroll.mutateAsync({ [idsKey]: ids, activity_id: activityId || undefined }))
      }
      setSelected(new Set())
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not enrol. Please try again')
    }
  }

  const columns: Column<Target>[] = [
    { key: 'label', header: isIndividual ? 'Person' : 'Household', render: (t) => t.label },
    { key: 'sub', header: 'LGA', render: (t) => <span className={styles.note}>{t.sub}</span> },
  ]

  const flaggedCount = bulk?.results.filter((r) => r.eligibility_flagged).length ?? 0

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isIndividual ? 'Enrol people' : 'Enrol households'}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={submit} loading={enroll.isPending || bulkEnroll.isPending} disabled={selected.size === 0}>
            {selected.size > 0 ? `Enrol ${selected.size}` : 'Enrol'}
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {error && (
          <p className={formStyles.alert} role="alert">
            {error}
          </p>
        )}

        {single && (
          <p role="status">
            {single.eligibility_flagged
              ? `Enrolled, but marked: ${single.eligibility_notes?.join(', ') || 'does not meet the rules'}`
              : 'Enrolled'}
          </p>
        )}

        {bulk && (
          <div className={styles.bulkResult} role="status">
            <Badge variant="success">{bulk.enrolled} enrolled</Badge>
            <Badge variant="neutral">{bulk.skipped} already in</Badge>
            <Badge variant="danger">{bulk.rejected} refused</Badge>
            {flaggedCount > 0 && <Badge variant="warning">{flaggedCount} do not meet the rules</Badge>}
          </div>
        )}

        <div className={formStyles.grid2}>
          {isIndividual && (
            <TextField
              label="Search by name"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          )}
          <SelectField
            label="Activity (optional)"
            placeholder="None"
            options={(activities.data?.items ?? []).map((a) => ({ value: a.id, label: a.name }))}
            value={activityId}
            onChange={(e) => setActivityId(e.target.value)}
          />
        </div>

        <DataTable
          caption={isIndividual ? 'People to enrol' : 'Households to enrol'}
          columns={columns}
          rows={targets}
          getRowId={(t) => t.id}
          loading={list.isLoading}
          selectedIds={selected}
          onToggleRow={toggle}
          getRowLabel={(t) => t.label}
          emptyTitle={isIndividual ? 'No one found' : 'No households found'}
          pagination={{ page, pageCount: list.data?.pagination?.total_pages ?? 1, onPageChange: setPage }}
        />
      </div>
    </Modal>
  )
}
