import { useState } from 'react'
import { TextButton } from '@/components/Console'
import { TextField } from '@/components/Field/TextField'
import { useDebounced } from '@/lib/hooks/useDebounced'
import { titleCase } from './constants'
import { useBeneficiaries } from './hooks'
import type { Beneficiary } from './types'
import styles from './PersonField.module.css'

const MOST = 6

const place = (person: Beneficiary) =>
  [person.lga && titleCase(person.lga), person.ward].filter(Boolean).join(', ') || 'No location recorded'

/** Pick one person the reader may already see, by name. */
export function PersonField({
  label,
  value,
  onChange,
  required = false,
}: {
  label: string
  value: Beneficiary | null
  onChange: (person: Beneficiary | null) => void
  required?: boolean
}) {
  const [query, setQuery] = useState('')
  const term = useDebounced(query.trim())
  const { data, isLoading, isError } = useBeneficiaries({ page: 1, perPage: MOST, search: term }, term.length > 1 && !value)
  const people = (data?.items ?? []).slice(0, MOST)

  if (value) {
    return (
      <div>
        <p className={styles.label}>{label}</p>
        <div className={styles.chosen}>
          <span>
            {value.full_name}
            <small>{place(value)}</small>
          </span>
          <TextButton onClick={() => onChange(null)}>Change</TextButton>
        </div>
      </div>
    )
  }

  return (
    <div>
      <TextField
        label={label}
        required={required}
        placeholder="Search by name"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div aria-live="polite">
        {isLoading && <p className={styles.note}>Searching</p>}
        {isError && <p className={styles.note}>Search failed. Please try again</p>}
        {data && term.length > 1 && people.length === 0 && <p className={styles.note}>No one found</p>}
        {people.length > 0 && term.length > 1 && (
          <ul className={styles.results}>
            {people.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(person)
                    setQuery('')
                  }}
                >
                  {person.full_name}
                  <small>{place(person)}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
