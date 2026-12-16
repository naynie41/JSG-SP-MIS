import { useState } from 'react'
import type { ReactNode } from 'react'
import { SearchX } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import type { Column } from '@/components/DataTable/DataTable'
import { cn } from '@/lib/utils/cn'
import { Blank } from './pieces'
import styles from './Console.module.css'

export interface FilterOption {
  value: string
  label: string
}

export interface ListFilter<T> {
  /** Shown as the "everything" choice and used as the control's name, e.g. "All roles". */
  label: string
  options: FilterOption[]
  test: (row: T, value: string) => boolean
}

/** Rows arrive one page at a time from the server, which also does the filtering. */
export interface ServerPage {
  page: number
  perPage: number
  total: number
  onPage: (page: number) => void
  /** Set while a filter is on, so an empty page reads "No matches", not "nothing here". */
  onClear?: () => void
}

interface ListTableProps<T> {
  caption: string
  columns: Column<T>[]
  rows: T[]
  getRowId: (row: T) => string
  /** Shown when there is nothing to list at all. */
  empty: ReactNode
  loading?: boolean
  search?: { label: string; text: (row: T) => string }
  filters?: ListFilter<T>[]
  /** Filter controls the caller owns (server-filtered lists). */
  toolbar?: ReactNode
  perPage?: number
  server?: ServerPage
}

export function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <input
      type="search"
      className={cn(styles.control, styles.search)}
      placeholder={label}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

/**
 * The console's list: search, filters, table, paging, and the two empty states a list
 * has ("nothing yet" and "no matches"). Filters rows in the browser unless `server` says
 * the pages come filtered already.
 */
export function ListTable<T>({
  caption,
  columns,
  rows,
  getRowId,
  empty,
  loading = false,
  search,
  filters = [],
  toolbar,
  perPage = 10,
  server,
}: ListTableProps<T>) {
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [localPage, setLocalPage] = useState(1)

  const term = query.trim().toLowerCase()
  const matching = server
    ? rows
    : rows.filter(
        (row) =>
          (!search || term === '' || search.text(row).toLowerCase().includes(term)) &&
          filters.every((filter, index) => !chosen[index] || filter.test(row, chosen[index])),
      )

  const total = server?.total ?? matching.length
  const size = server?.perPage ?? perPage
  const pageCount = Math.max(1, Math.ceil(total / size))
  const page = Math.min(server?.page ?? localPage, pageCount)
  const goTo = server?.onPage ?? setLocalPage
  const shown = server ? rows : matching.slice((page - 1) * size, page * size)

  const nothingAtAll = !loading && rows.length === 0 && !server?.onClear
  const clear =
    server?.onClear ??
    (() => {
      setQuery('')
      setChosen([])
      setLocalPage(1)
    })

  if (nothingAtAll) {
    return <div className={styles.tableBox}>{empty}</div>
  }

  return (
    <>
      {(toolbar || search || filters.length > 0) && (
        <div className={styles.filters}>
          {search && (
            <SearchBox
              label={search.label}
              value={query}
              onChange={(value) => {
                setQuery(value)
                setLocalPage(1)
              }}
            />
          )}
          {filters.map((filter, index) => (
            <FilterSelect
              key={filter.label}
              label={filter.label}
              options={filter.options}
              value={chosen[index] ?? ''}
              onChange={(value) => {
                setChosen((current) => filters.map((_, i) => (i === index ? value : (current[i] ?? ''))))
                setLocalPage(1)
              }}
            />
          ))}
          {toolbar}
        </div>
      )}

      <div className={styles.tableBox}>
        {!loading && shown.length === 0 ? (
          <Blank
            icon={SearchX}
            title="No matches"
            action={
              <Button variant="tertiary" onClick={clear}>
                Clear filters
              </Button>
            }
          />
        ) : (
          // Focusable because it scrolls sideways on a narrow screen (WCAG 2.1.1).
          <div className={styles.scroll} tabIndex={0} role="region" aria-label={caption}>
            <table className={styles.table} aria-busy={loading || undefined}>
              <caption className="sr-only">{caption}</caption>
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.key} scope="col" className={column.align === 'right' ? styles.right : undefined}>
                      {column.header || <span className="sr-only">Actions</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 6 }, (_, row) => (
                      <tr key={row}>
                        {columns.map((column, index) => (
                          <td key={column.key}>
                            <span className={styles.skeleton} style={{ width: `${45 + ((row + index) % 4) * 12}%` }} />
                          </td>
                        ))}
                      </tr>
                    ))
                  : shown.map((row) => (
                      <tr key={getRowId(row)}>
                        {columns.map((column) => (
                          <td key={column.key} className={column.align === 'right' ? styles.right : undefined}>
                            {column.render(row)}
                          </td>
                        ))}
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && total > size && (
        <div className={styles.foot}>
          <span>
            {(page - 1) * size + 1}–{Math.min(total, page * size)} of {total.toLocaleString()}
          </span>
          <button type="button" className={styles.textButton} disabled={page <= 1} onClick={() => goTo(page - 1)}>
            Previous
          </button>
          <button type="button" className={styles.textButton} disabled={page >= pageCount} onClick={() => goTo(page + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  )
}

/** A filter drop-down whose first choice means "everything". */
export function FilterSelect({
  label,
  options,
  value,
  onChange,
  narrow = false,
}: {
  label: string
  options: FilterOption[]
  value: string
  onChange: (value: string) => void
  narrow?: boolean
}) {
  return (
    <select
      className={cn(styles.control, narrow && styles.narrow)}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
