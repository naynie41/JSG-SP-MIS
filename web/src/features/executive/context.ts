import { createContext, useContext } from 'react'
import type { DashboardFilterValue, FilterOptions } from '@/features/dashboard/types'
import type { Measure } from './charts'
import type { ExecutiveModel } from './model'

/** What differs between the suites that share these pages. */
export interface Suite {
  /** Address of the overview, e.g. '/executive'. */
  base: string
  /** Address of the map page. */
  map: string
  /** What the map can show, the first by default. */
  measures: Measure[]
}

export interface ExecutiveContextValue extends Suite {
  model: ExecutiveModel
  filter: DashboardFilterValue
  /** Any filter at all is on. */
  filtered: boolean
  setFilter: (next: DashboardFilterValue) => void
  options?: FilterOptions
  /** An executive page's address with the active filter kept on it. */
  href: (to: string) => string
}

export const ExecutiveContext = createContext<ExecutiveContextValue | null>(null)

export function useExecutive(): ExecutiveContextValue {
  const value = useContext(ExecutiveContext)
  if (!value) throw new Error('useExecutive must be used inside SuiteLayout')
  return value
}
