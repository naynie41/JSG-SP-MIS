import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Outlet, useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess } from '@/components/Console'
import { useDashboard } from '@/features/dashboard/hooks'
import { EMPTY_FILTER } from '@/features/dashboard/types'
import type { DashboardFilterValue, DashboardResponse } from '@/features/dashboard/types'
import type { CoverageRow } from '@/features/gis/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { cn } from '@/lib/utils/cn'
import consoleStyles from '@/features/console/console.module.css'
import { ExecutiveContext } from './context'
import type { Suite } from './context'
import { describeFilter, isFiltered, readFilter, writeFilter } from './filter'
import { useAreas } from './hooks'
import type { ExecutiveModel } from './model'
import styles from './executive.module.css'

interface SuiteLayoutProps extends Suite {
  /** The roles these pages are for, and what anyone else is told. */
  roles: readonly string[]
  denied: string
  read: (data: DashboardResponse, rows: CoverageRow[]) => ExecutiveModel
  /** Shown in place of the pages, given the unfiltered figures, when there is nothing to report on. */
  blank?: (data: DashboardResponse) => ReactNode
}

/**
 * The shell of the executive and partner views (Phases 6E and 6P, and the oversight console's
 * agency and map pages), whose readers visit rarely
 * and read for a minute. It fetches once, keeps the filter in the address, and gives every
 * page the same figures. Read-only and aggregate; the guard is a courtesy, the server
 * enforces role and scope.
 */
export function SuiteLayout({ roles, denied, read, blank, ...suite }: SuiteLayoutProps) {
  const { user, hasPermission } = useAuth()
  const [params, setParams] = useSearchParams()
  const filter = useMemo(() => readFilter(params), [params])
  const filtered = isFiltered(filter)
  const setFilter = (next: DashboardFilterValue) => setParams((current) => writeFilter(current, next))

  const allowed = roles.includes(user?.role?.key ?? '') && hasPermission('dashboard.view')
  const dashboard = useDashboard(filter, allowed)
  const areas = useAreas('lga', filter, allowed)
  const model = useMemo(
    () => (dashboard.data && areas.data ? read(dashboard.data, areas.data.rows) : null),
    [read, dashboard.data, areas.data],
  )

  if (!allowed) return <NoAccess>{denied}</NoAccess>

  const options = dashboard.data?.filter_options
  const href = (to: string) => {
    const [path, query] = to.split('?')
    const search = writeFilter(new URLSearchParams(query), filter).toString()
    return search ? `${path}?${search}` : path
  }

  return (
    <div className={cn(consoleStyles.console, styles.pages)}>
      {filtered && (
        <div className={styles.active}>
          <p>
            Showing <strong>{describeFilter(filter, options) || 'filtered figures'}</strong>
          </p>
          <Button variant="link" leftIcon={X} onClick={() => setFilter(EMPTY_FILTER)}>
            Clear filter
          </Button>
        </div>
      )}
      {model ? (
        <ExecutiveContext.Provider value={{ ...suite, model, filter, filtered, setFilter, options, href }}>
          <div className={dashboard.isPlaceholderData || areas.isPlaceholderData ? consoleStyles.updating : undefined}>
            {(!filtered && dashboard.data && blank?.(dashboard.data)) || <Outlet />}
          </div>
        </ExecutiveContext.Provider>
      ) : dashboard.isError || areas.isError ? (
        <LoadError
          what="the figures"
          onRetry={() => {
            if (!dashboard.data) void dashboard.refetch()
            if (!areas.data) void areas.refetch()
          }}
        />
      ) : (
        <Loading label="Loading figures" />
      )}
    </div>
  )
}
