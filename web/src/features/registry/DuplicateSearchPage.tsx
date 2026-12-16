import { useState } from 'react'
import type { FormEvent } from 'react'
import { Search, UserSearch } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { BlankPanel, NoAccess, Panel } from '@/components/Console'
import { SelectField } from '@/components/Field/SelectField'
import { TextField } from '@/components/Field/TextField'
import { ListPage } from '@/features/console/Detail'
import { useAuth } from '@/lib/auth/AuthProvider'
import { ApiError } from '@/types/api'
import { GENDER_OPTIONS, LGA_OPTIONS, MATCH_BAND_LABELS, MATCH_FIELD_LABELS } from './constants'
import { useDuplicateSearch } from './hooks'
import { MatchRevealPanel } from './MatchRevealPanel'
import { RequestToServeButton } from './RequestToServeButton'
import type { SearchQuery } from './api'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

const EMPTY = { nin: '', bvn: '', phone: '', first_name: '', last_name: '', date_of_birth: '', gender: '', lga: '' }

/**
 * Is this person already registered by anyone (FR-DUP-04)? Runs the same matching as an
 * upload, shows only what may be seen of another agency's record, and can ask to serve them.
 */
export function PersonCheck() {
  const { hasPermission, user } = useAuth()
  const canServe = hasPermission('beneficiary.create')
  const search = useDuplicateSearch()
  const [query, setQuery] = useState(EMPTY)

  if (!hasPermission('beneficiary-lookup.view')) return <NoAccess>You do not have permission to search the registry</NoAccess>

  const set = (key: keyof typeof EMPTY) => (event: { target: { value: string } }) =>
    setQuery({ ...query, [key]: event.target.value })

  // One of these lets the server look people up instead of reading the whole registry.
  const enough = [query.nin, query.bvn, query.phone, query.last_name].some((value) => value.trim() !== '')

  function submit(event: FormEvent) {
    event.preventDefault()
    search.mutate(
      Object.fromEntries(
        Object.entries(query)
          .map(([key, value]) => [key, value.trim()])
          .filter(([, value]) => value !== ''),
      ) as SearchQuery,
    )
  }

  return (
    <div className={styles.even}>
      <Panel title="Person to check">
        <form onSubmit={submit} className={layout.form} noValidate>
          {search.isError && (
            <p className={layout.alert} role="alert">
              {search.error instanceof ApiError ? search.error.message : 'The search failed. Please try again'}
            </p>
          )}
          <div className={layout.grid2}>
            <TextField label="NIN" inputMode="numeric" value={query.nin} onChange={set('nin')} />
            <TextField label="BVN" inputMode="numeric" value={query.bvn} onChange={set('bvn')} />
            <TextField label="Phone" type="tel" value={query.phone} onChange={set('phone')} />
            <TextField label="Date of birth" type="date" value={query.date_of_birth} onChange={set('date_of_birth')} />
            <TextField label="First name" value={query.first_name} onChange={set('first_name')} />
            <TextField label="Last name" value={query.last_name} onChange={set('last_name')} />
            <SelectField label="Gender" placeholder="Any" options={GENDER_OPTIONS} value={query.gender} onChange={set('gender')} />
            <SelectField label="LGA" placeholder="Any" options={LGA_OPTIONS} value={query.lga} onChange={set('lga')} />
          </div>
          <div className={styles.actions}>
            {!enough && <span className={styles.note}>Enter a NIN, BVN, phone or last name</span>}
            <Button type="submit" leftIcon={Search} loading={search.isPending} disabled={!enough}>
              Check
            </Button>
          </div>
        </form>
      </Panel>

      <div className={styles.stack} aria-live="polite">
        {!search.data ? (
          <BlankPanel icon={UserSearch} title="Matches appear here" />
        ) : search.data.length === 0 ? (
          <BlankPanel icon={UserSearch} title="No match found" />
        ) : (
          search.data.map(({ beneficiary, band, matched_fields }, index) => {
            const yours = beneficiary.owner_mda?.id === user?.mda?.id
            return (
              <Panel
                key={beneficiary.id ?? index}
                title={MATCH_BAND_LABELS[band]}
                aside={<Badge variant={statusVariant(`match.${band}`)}>{matchedOn(matched_fields)}</Badge>}
              >
                <div className={styles.stack}>
                  <MatchRevealPanel reveal={beneficiary} />
                  {canServe && beneficiary.id && !yours && (
                    <div>
                      <RequestToServeButton beneficiaryId={beneficiary.id} />
                    </div>
                  )}
                  {yours && <p className={styles.note}>Already one of your people</p>}
                </div>
              </Panel>
            )
          })
        )}
      </div>
    </div>
  )
}

const matchedOn = (fields: string[]) => `Same ${fields.map((field) => MATCH_FIELD_LABELS[field] ?? field).join(', ')}`

export function DuplicateSearchPage() {
  return (
    <ListPage title="Check a person">
      <PersonCheck />
    </ListPage>
  )
}
