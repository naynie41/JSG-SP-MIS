import { useEffect, useState } from 'react'
import { DatabaseZap, FileUp, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import {
  Blank,
  BlankPanel,
  consoleStyles,
  FilterSelect,
  ListTable,
  LoadError,
  Loading,
  NoAccess,
  Page,
  Panel,
  Stats,
  TwoLine,
} from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { useDashboard } from '@/features/dashboard/hooks'
import { useMdas } from '@/features/mdas/hooks'
import { useImportSearch } from '@/features/registry/hooks'
import type { ImportBatch } from '@/features/registry/types'
import { countText } from '@/features/reports/counts'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { BarPanel, COLOR, Meters, shareOf, Split } from './charts'
import { AgePanel, GenderSplit, GrowthPanel, HouseholdPanel, LgaPanel, SourceSplit } from './figures'
import { useAdminSummary } from './hooks'
import styles from './console.module.css'

const count = (value: number | null | undefined) => (value ?? 0).toLocaleString()

/* -------------------------------------------------------------------- people */

function PeoplePanel() {
  const { data, isLoading, refetch } = useDashboard()

  if (isLoading) return <Loading label="Loading registry" />
  if (!data) return <LoadError what="the registry" onRetry={() => void refetch()} />

  const { metrics } = data
  const minimum = data.min_cell_size ?? null
  const { beneficiaries, households } = metrics.registry
  const population = metrics.population

  if (beneficiaries.total === 0) return <BlankPanel icon={Users} title="No one is registered yet" />

  return (
    <>
      <Stats
        label="Registry"
        items={[
          { label: 'Beneficiaries', value: countText(beneficiaries.total, minimum) },
          { label: 'Households', value: count(households?.total) },
          { label: 'LGAs covered', value: count(population?.lgas_covered) },
          { label: 'Wards covered', value: count(population?.wards_covered) },
          {
            label: `New in ${population?.period_days ?? 30} days`,
            value: countText(population?.new_registrations_period ?? 0, minimum),
          },
        ]}
      />
      <div className={styles.grid}>
        <GrowthPanel points={metrics.trends?.beneficiaries_cumulative} />
        <AgePanel metrics={metrics} minimum={minimum} />
        <LgaPanel metrics={metrics} minimum={minimum} />
        <div className={styles.stack}>
          <Panel title="Where records came from">
            <SourceSplit bySource={beneficiaries.by_source} total={beneficiaries.total} />
          </Panel>
          <Panel title="Women and men">
            <GenderSplit metrics={metrics} minimum={minimum} />
          </Panel>
          <HouseholdPanel metrics={metrics} minimum={minimum} />
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------- quality */

/** Completeness is whether a field is filled in, never what it holds (SECURITY.md §4). */
function QualityPanel() {
  const dashboard = useDashboard()
  const summary = useAdminSummary()

  if (dashboard.isLoading || summary.isLoading) return <Loading label="Loading data quality" />
  if (!dashboard.data || !summary.data) {
    return (
      <LoadError
        what="data quality"
        onRetry={() => {
          void dashboard.refetch()
          void summary.refetch()
        }}
      />
    )
  }

  const { registry, registry_quality: quality, duplicates } = dashboard.data.metrics
  const imports = summary.data.registry

  if (registry.beneficiaries.total === 0 && imports.imports_total === 0) {
    return <BlankPanel icon={DatabaseZap} title="No records to check yet" />
  }

  const served = duplicates?.resolved_served ?? 0
  const decided = Math.max(0, imports.duplicates_resolved - served)
  const other =
    imports.imports_total - imports.imports_completed - imports.imports_in_progress - imports.imports_failed

  return (
    <div className={`${styles.grid} ${styles.top}`}>
      <Panel title="How complete records are">
        <Meters
          rows={[
            { label: 'All fields', rate: quality?.data_completeness },
            { label: 'Has a NIN', rate: quality?.nin_completeness },
            { label: 'Has a phone number', rate: quality?.phone_completeness },
            { label: 'Imported rows accepted', rate: imports.validation_rate },
          ]}
        />
      </Panel>
      <Panel
        title="Rows imported"
        aside={
          <Link to="/admin/registry?tab=imports" className={styles.link}>
            Imports
          </Link>
        }
      >
        <Split
          title="Rows"
          total={imports.rows_total}
          parts={[
            { label: 'accepted', value: imports.rows_valid, color: COLOR.main },
            { label: 'rejected', value: imports.rows_invalid, color: COLOR.attention },
          ]}
        />
      </Panel>
      <Panel title="Possible duplicates">
        <Split
          title="Found"
          total={imports.duplicates_surfaced}
          parts={[
            { label: 'already registered', value: served, color: COLOR.main },
            { label: 'decided another way', value: decided, color: COLOR.second },
            { label: 'waiting', value: imports.duplicates_pending, color: COLOR.attention },
          ]}
        />
        {imports.duplicate_rate !== null && (
          <p className={styles.rate}>
            <strong>{shareOf(imports.duplicate_rate, 1)}</strong> of imported rows may already be registered
          </p>
        )}
      </Panel>
      <BarPanel
        title="Import files by status"
        unit="files"
        rows={[
          { label: 'Completed', value: imports.imports_completed },
          { label: 'In progress', value: imports.imports_in_progress },
          { label: 'Failed', value: imports.imports_failed },
          { label: 'Not finished', value: Math.max(0, other) },
        ]}
      />
    </div>
  )
}

/* ------------------------------------------------------------------- imports */

const STATUS_LABELS: Record<string, string> = {
  mapping_required: 'Needs column match',
  pending: 'Waiting',
  processing: 'Checking',
  preview_ready: 'Ready to review',
  committing: 'Saving',
  completed: 'Completed',
  failed: 'Failed',
}
const PER_PAGE = 10

/** Every MDA's uploads. Read only: bulk ingestion belongs to an acting MDA (Decisions §10). */
function ImportsPanel() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('beneficiary.view')
  const { data: mdas } = useMdas(hasPermission('mda.view'))

  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  // The server does the searching, so wait for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [typed])

  const { data, isLoading, refetch } = useImportSearch({ page, per_page: PER_PAGE, status, q }, canView)

  if (!canView) return <NoAccess>You do not have permission to view imports.</NoAccess>
  if (!isLoading && !data) return <LoadError what="imports" onRetry={() => void refetch()} />

  const filtered = q !== '' || status !== ''
  const columns: Column<ImportBatch>[] = [
    {
      key: 'file',
      header: 'File',
      render: (b) => <TwoLine main={b.original_filename} sub={mdas?.find((mda) => mda.id === b.owner_mda_id)?.name} />,
    },
    { key: 'uploaded', header: 'Uploaded', render: (b) => formatDay(b.created_at) },
    { key: 'rows', header: 'Rows', align: 'right', render: (b) => count(b.summary.total_rows) },
    { key: 'valid', header: 'Valid', align: 'right', render: (b) => count(b.summary.valid_rows) },
    { key: 'saved', header: 'Saved', align: 'right', render: (b) => count(b.summary.committed_rows) },
    {
      key: 'status',
      header: 'Status',
      render: (b) => (
        <Badge variant={b.status === 'mapping_required' ? 'warning' : statusVariant(`batch.${b.status}`)}>
          {STATUS_LABELS[b.status] ?? b.status}
        </Badge>
      ),
    },
  ]

  return (
    <ListTable
      caption="Imports"
      columns={columns}
      rows={data?.items ?? []}
      getRowId={(b) => b.id}
      loading={isLoading}
      toolbar={
        <>
          <input
            type="search"
            className={`${consoleStyles.control} ${consoleStyles.search}`}
            placeholder="Search files"
            aria-label="Search files"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <FilterSelect
            label="All statuses"
            options={Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
        </>
      }
      server={{
        page,
        perPage: PER_PAGE,
        total: data?.pagination?.total ?? 0,
        onPage: setPage,
        onClear: filtered
          ? () => {
              setTyped('')
              setQ('')
              setStatus('')
              setPage(1)
            }
          : undefined,
      }}
      empty={<Blank icon={FileUp} title="No imports yet" />}
    />
  )
}

/**
 * The shared registry, read only and in aggregate: its size, how good its records are,
 * and the files that fed it. No beneficiary record is read here.
 */
export function AdminRegistryPage() {
  const { hasPermission } = useAuth()
  if (!hasPermission('dashboard.view')) return <NoAccess>You do not have permission to view the registry.</NoAccess>

  return (
    <Page
      label="Registry"
      tabs={[
        { id: 'people', label: 'People', content: <PeoplePanel /> },
        { id: 'quality', label: 'Data quality', content: <QualityPanel /> },
        { id: 'imports', label: 'Imports', content: <ImportsPanel /> },
      ]}
    />
  )
}
