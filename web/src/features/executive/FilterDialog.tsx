import { useState } from 'react'
import { Button } from '@/components/Button/Button'
import { SelectField } from '@/components/Field/SelectField'
import { Modal } from '@/components/Modal/Modal'
import type { DashboardFilterValue } from '@/features/dashboard/types'
import { titleCase } from '@/features/registry/constants'
import { useExecutive } from './context'
import { MONTHS, QUARTERS } from './filter'
import styles from './executive.module.css'

const byName = (list: string[] = []) => list.map((value) => ({ value, label: titleCase(value) }))

/** Mounted each time it opens, so a cancelled change is gone the next time. */
export function FilterDialog({ onClose }: { onClose: () => void }) {
  const { filter, setFilter, options } = useExecutive()
  const [draft, setDraft] = useState(filter)

  const field = (key: keyof DashboardFilterValue, label: string, choices: { value: string; label: string }[]) => (
    <SelectField
      label={label}
      value={draft[key]?.toString() ?? ''}
      options={[{ value: '', label: 'All' }, ...choices]}
      onChange={(event) => {
        const raw = event.target.value
        const value = raw === '' ? null : PERIOD.includes(key) ? Number(raw) : raw
        setDraft((current) => ({
          ...current,
          // A quarter and a month cannot both set the period.
          ...(key === 'quarter' && { month: null }),
          ...(key === 'month' && { quarter: null }),
          [key]: value,
        }))
      }}
    />
  )

  return (
    <Modal
      open
      onClose={onClose}
      title="Filter"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setFilter(draft)
              onClose()
            }}
          >
            Show results
          </Button>
        </>
      }
    >
      <div className={styles.fields}>
        {field('year', 'Year', (options?.years ?? []).map((year) => ({ value: String(year), label: String(year) })))}
        {field('quarter', 'Quarter', QUARTERS.map((label, index) => ({ value: String(index + 1), label })))}
        {field('month', 'Month', MONTHS.map((label, index) => ({ value: String(index + 1), label })))}
        {field('mda_id', 'Agency', (options?.mdas ?? []).map(({ id, name }) => ({ value: id, label: name })))}
        {field(
          'programme_id',
          'Programme',
          (options?.programmes ?? []).map(({ id, name }) => ({ value: id, label: titleCase(name) })),
        )}
        {field('lga', 'Local government area', byName(options?.lgas))}
        {field('ward', 'Ward', byName(options?.wards))}
      </div>
    </Modal>
  )
}

const PERIOD: (keyof DashboardFilterValue)[] = ['year', 'quarter', 'month']
