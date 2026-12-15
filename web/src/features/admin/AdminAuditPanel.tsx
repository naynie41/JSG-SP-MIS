import { useEffect, useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Blank, FilterSelect, ListTable, LoadError, Muted, NoAccess, TwoLine, consoleStyles } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { useToast } from '@/components/Toast/ToastProvider'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay, formatTime } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { adminApi } from './api'
import { auditAction } from './auditActions'
import { useAuditLogs } from './hooks'
import type { AuditEntry, AuditFilters } from './types'

const CATEGORIES = [
  { value: 'security', label: 'Sign-in and security' },
  { value: 'permission', label: 'Permission changes' },
  { value: 'service_request', label: 'Requests to serve' },
  { value: 'data_access', label: 'Data access and export' },
  { value: 'activity', label: 'User activity' },
]

const COLUMNS: Column<AuditEntry>[] = [
  { key: 'at', header: 'When', render: (e) => <TwoLine main={formatDay(e.at)} sub={formatTime(e.at)} /> },
  { key: 'action', header: 'Action', render: (e) => <strong>{auditAction(e.action)}</strong> },
  { key: 'person', header: 'Person', render: (e) => <TwoLine main={e.actor} sub={e.actor_mda} /> },
  {
    key: 'changed',
    header: 'Changed',
    render: (e) => <Muted>{e.changed_fields.map((field) => sentence(field).toLowerCase()).join(', ')}</Muted>,
  },
  { key: 'ip', header: 'IP address', render: (e) => e.ip_address },
  { key: 'record', header: 'Record', align: 'right', render: (e) => e.chain_position },
]

/**
 * The immutable, hash-chained audit log (FR-AUD-01), read only: it filters and exports
 * the existing log and writes nothing itself. Export goes through the audited engine.
 *
 * PII SAFETY: each row is the audit envelope plus the NAMES of the fields that changed.
 * Recorded before/after values never reach the client.
 */
export function AdminAuditPanel() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canView = hasPermission('dashboard.view')

  const [filters, setFilters] = useState<AuditFilters>({ page: 1 })
  const [typed, setTyped] = useState('')
  const [exporting, setExporting] = useState(false)

  const set = (change: AuditFilters) => setFilters((current) => ({ ...current, page: 1, ...change }))

  // The server does the searching, so wait for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => {
      const q = typed.trim() || undefined
      setFilters((current) => (current.q === q ? current : { ...current, q, page: 1 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [typed])

  const { data, isLoading, refetch } = useAuditLogs(filters, canView)

  if (!canView) return <NoAccess>You do not have permission to review the audit log.</NoAccess>
  if (!isLoading && !data) return <LoadError what="the audit log" onRetry={() => void refetch()} />

  const filtered = Boolean(filters.q || filters.category || filters.from || filters.to)

  async function runExport() {
    setExporting(true)
    try {
      await adminApi.exportAuditLogs('csv', filters)
    } catch {
      toast.error('Could not export the audit log', 'Please try again.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <ListTable
      caption="Audit log"
      columns={COLUMNS}
      rows={data?.items ?? []}
      getRowId={(e) => e.id}
      loading={isLoading}
      toolbar={
        <>
          <input
            type="search"
            className={`${consoleStyles.control} ${consoleStyles.search}`}
            placeholder="Search by person"
            aria-label="Search by person"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <FilterSelect
            label="All activity"
            options={CATEGORIES}
            value={filters.category ?? ''}
            onChange={(category) => set({ category: category || undefined })}
          />
          <input
            type="date"
            className={consoleStyles.control}
            aria-label="From date"
            title="From date"
            max={filters.to}
            value={filters.from ?? ''}
            onChange={(event) => set({ from: event.target.value || undefined })}
          />
          <input
            type="date"
            className={consoleStyles.control}
            aria-label="To date"
            title="To date"
            min={filters.from}
            value={filters.to ?? ''}
            onChange={(event) => set({ to: event.target.value || undefined })}
          />
          {hasPermission('reporting.export') && (
            <Button variant="tertiary" leftIcon={Download} loading={exporting} onClick={() => void runExport()}>
              Export CSV
            </Button>
          )}
        </>
      }
      server={{
        page: filters.page ?? 1,
        perPage: data?.pagination?.per_page ?? 25,
        total: data?.pagination?.total ?? 0,
        onPage: (page) => setFilters((current) => ({ ...current, page })),
        onClear: filtered
          ? () => {
              setTyped('')
              setFilters({ page: 1 })
            }
          : undefined,
      }}
      empty={<Blank icon={ShieldCheck} title="Nothing recorded yet" />}
    />
  )
}
