import { createContext, useContext } from 'react'
import type { DashboardFilterValue, FilterOptions } from '@/features/dashboard/types'
import type { ExecutiveModel } from './model'

export interface ExecutiveContextValue {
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
  if (!value) throw new Error('useExecutive must be used inside ExecutiveLayout')
  return value
}
