import { EMPTY_FILTER } from '@/features/dashboard/types'
import type { DashboardFilterValue, FilterOptions } from '@/features/dashboard/types'
import { titleCase } from '@/features/registry/constants'

/*
 * The filter is the query string: the back button undoes a change, and a filtered page can
 * be bookmarked or sent to a colleague. The pages keep their own parameters beside it.
 */

const NUMBERS = ['year', 'quarter', 'month']
const KEYS = Object.keys(EMPTY_FILTER) as (keyof DashboardFilterValue)[]

export const QUARTERS = ['January to March', 'April to June', 'July to September', 'October to December']
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function readFilter(params: URLSearchParams): DashboardFilterValue {
  const entries = KEYS.map((key) => {
    const raw = params.get(key)
    if (!NUMBERS.includes(key)) return [key, raw || null]
    const number = Number(raw)
    return [key, raw && Number.isInteger(number) ? number : null]
  })
  return Object.fromEntries(entries) as DashboardFilterValue
}

export function writeFilter(params: URLSearchParams, filter: DashboardFilterValue): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const key of KEYS) {
    if (filter[key] === null) next.delete(key)
    else next.set(key, String(filter[key]))
  }
  return next
}

export const isFiltered = (filter: DashboardFilterValue) => KEYS.some((key) => filter[key] !== null)

/** 'April to June, 2026, Ministry of Health' */
export function describeFilter(filter: DashboardFilterValue, options?: FilterOptions): string {
  const named = (list: { id: string; name: string }[] | undefined, id: string | null) =>
    id && (list?.find((item) => item.id === id)?.name ?? null)
  const programme = named(options?.programmes, filter.programme_id)

  return [
    filter.quarter && QUARTERS[filter.quarter - 1],
    filter.month && MONTHS[filter.month - 1],
    filter.year,
    named(options?.mdas, filter.mda_id),
    programme && titleCase(programme),
    filter.lga && titleCase(filter.lga),
    filter.ward && `${titleCase(filter.ward)} ward`,
  ]
    .filter(Boolean)
    .join(', ')
}
