import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChartColumn, Eye, FileUp, House, List, Pencil, Trash2, Users } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import {
  Blank,
  FilterSelect,
  ListTable,
  LoadError,
  Loading,
  Muted,
  NoAccess,
  Page,
  PageActions,
  Panel,
  SearchBox,
  Segmented,
  TwoLine,
} from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { DataTableExport } from '@/components/DataTable/DataTableExport'
import { Menu } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { Meters } from '@/features/console/charts'
import { AgePanel, GenderSplit, GrowthPanel, LgaPanel, SourceSplit } from '@/features/console/figures'
import { useStartNew } from '@/features/console/useStartNew'
import { useDashboard } from '@/features/dashboard/hooks'
import { EditBeneficiaryModal } from '@/features/registry/EditBeneficiaryModal'
import { UploadModal } from '@/features/registry/UploadModal'
import {
  GENDER_LABELS,
  IMPORT_STATUS_LABELS,
  LGA_OPTIONS,
  REGISTRATION_SOURCE_LABELS,
  STATUS_OPTIONS,
  titleCase,
} from '@/features/registry/constants'
import {
  useBeneficiaries,
  useDeleteBeneficiary,
  useDeleteHousehold,
  useHouseholds,
  useImportSearch,
} from '@/features/registry/hooks'
import type { Beneficiary, Household, ImportBatch } from '@/features/registry/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useDebounced } from '@/lib/hooks/useDebounced'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { useUploadsToFinish } from './hooks'
import styles from '@/features/console/console.module.css'

const PER_PAGE = 25
const count = (value: number | null | undefined) => (value ?? 0).toLocaleString()
const GENDERS = Object.entries(GENDER_LABELS).map(([value, label]) => ({ value, label }))

const Place = ({ lga, ward }: { lga: string | null; ward: string | null }) =>
  lga ? <TwoLine main={titleCase(lga)} sub={ward} /> : <Muted>Not set</Muted>

/* -------------------------------------------------------------------- people */

function PeopleCharts() {
  const { data, isLoading, refetch } = useDashboard()

  if (isLoading) return <Loading label="Loading charts" />
  if (!data) return <LoadError what="charts" onRetry={() => void refetch()} />

  const { metrics } = data
  const minimum = data.min_cell_size ?? null
  const { beneficiaries } = metrics.registry
  const quality = metrics.registry_quality

  return (
    <div className={styles.grid}>
      <GrowthPanel points={metrics.trends?.beneficiaries_cumulative} />
      <AgePanel metrics={metrics} minimum={minimum} />
      <LgaPanel metrics={metrics} minimum={minimum} />
      <div className={styles.stack}>
        <Panel title="Women and men">
          <GenderSplit metrics={metrics} minimum={minimum} />
        </Panel>
        <Panel title="Where records came from">
          <SourceSplit bySource={beneficiaries.by_source} total={beneficiaries.total} />
        </Panel>
        <Panel title="How complete records are">
          <Meters
            rows={[
              { label: 'All fields', rate: quality?.data_completeness },
              { label: 'Has a NIN', rate: quality?.nin_completeness },
              { label: 'Has a phone number', rate: quality?.phone_completeness },
            ]}
          />
        </Panel>
      </div>
    </div>
  )
}

function PeopleList({ upload }: { upload?: ReactNode }) {
  const navigate = useNavigate()
  const { hasPermission, user } = useAuth()
  const canEdit = hasPermission('beneficiary.edit')
  const remove = useDeleteBeneficiary()

  const [typed, setTyped] = useState('')
  const search = useDebounced(typed.trim())
  const [filter, setFilter] = useState({ lga: '', gender: '', status: '' })
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Beneficiary | null>(null)
  const [removing, setRemoving] = useState<Beneficiary | null>(null)

  const { data, isLoading, refetch } = useBeneficiaries({ page, perPage: PER_PAGE, search, ...filter })
  if (!isLoading && !data) return <LoadError what="people" onRetry={() => void refetch()} />

  const filtered = search !== '' || Object.values(filter).some(Boolean)
  const set = (key: keyof typeof filter) => (value: string) => {
    setFilter({ ...filter, [key]: value })
    setPage(1)
  }

  const columns: Column<Beneficiary>[] = [
    {
      key: 'name',
      header: 'Name',
      render: (b) => (
        <Link to={`/beneficiaries/${b.id}`} className={styles.link}>
          {b.full_name}
        </Link>
      ),
    },
    { key: 'lga', header: 'LGA', render: (b) => <Place lga={b.lga} ward={b.ward} /> },
    {
      key: 'gender',
      header: 'Gender',
      render: (b) => (b.gender ? GENDER_LABELS[b.gender] : <Muted>Not set</Muted>),
    },
    {
      key: 'source',
      header: 'Added from',
      render: (b) => REGISTRATION_SOURCE_LABELS[b.registration_source] ?? sentence(b.registration_source),
    },
    { key: 'registered', header: 'Registered', render: (b) => formatDay(b.registration_date) },
    {
      key: 'status',
      header: 'Status',
      render: (b) => <Badge variant={statusVariant(`beneficiary.${b.status}`)}>{sentence(b.status)}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (b) => (
        <Menu
          label={`Actions for ${b.full_name}`}
          actions={[
            { label: 'Open', icon: Eye, onSelect: () => navigate(`/beneficiaries/${b.id}`) },
            // Only the owner corrects a record (Decisions §8).
            ...(canEdit && user?.mda?.id === b.owner_mda_id
              ? [
                  { label: 'Edit', icon: Pencil, onSelect: () => setEditing(b) },
                  { label: 'Delete', icon: Trash2, danger: true, onSelect: () => setRemoving(b) },
                ]
              : []),
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <PageActions>
        <DataTableExport
          endpoint="/beneficiaries/export"
          permission="beneficiary.export"
          params={{
            search: search || undefined,
            'filter[lga]': filter.lga || undefined,
            'filter[gender]': filter.gender || undefined,
            'filter[status]': filter.status || undefined,
          }}
        />
        {upload}
      </PageActions>

      <ListTable
        caption="People"
        columns={columns}
        rows={data?.items ?? []}
        getRowId={(b) => b.id}
        loading={isLoading}
        toolbar={
          <>
            <SearchBox
              label="Search by name"
              value={typed}
              onChange={(value) => {
                setTyped(value)
                setPage(1)
              }}
            />
            <FilterSelect label="All LGAs" options={LGA_OPTIONS} value={filter.lga} onChange={set('lga')} />
            <FilterSelect label="Women and men" options={GENDERS} value={filter.gender} onChange={set('gender')} />
            <FilterSelect label="All statuses" options={STATUS_OPTIONS} value={filter.status} onChange={set('status')} />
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
                setFilter({ lga: '', gender: '', status: '' })
                setPage(1)
              }
            : undefined,
        }}
        empty={
          <Blank icon={Users} title="No one is registered yet" action={upload}>
            People are added by uploading a file
          </Blank>
        }
      />

      {editing && <EditBeneficiaryModal open beneficiary={editing} onClose={() => setEditing(null)} />}

      <ConfirmDialog
        open={removing !== null}
        danger
        title="Delete this person?"
        confirmLabel="Delete"
        loading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id, { onSettled: () => setRemoving(null) })}
      >
        <strong>{removing?.full_name}</strong> leaves the registry. An administrator can restore the record.
      </ConfirmDialog>
    </>
  )
}

function PeoplePanel({ upload }: { upload?: ReactNode }) {
  const { hasPermission } = useAuth()
  const [view, setView] = useState<'list' | 'charts'>('list')

  return (
    <>
      {hasPermission('dashboard.view') && (
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'List', icon: List },
            { value: 'charts', label: 'Charts', icon: ChartColumn },
          ]}
        />
      )}
      {view === 'charts' ? <PeopleCharts /> : <PeopleList upload={upload} />}
    </>
  )
}

/* ---------------------------------------------------------------- households */

function HouseholdsPanel() {
  const navigate = useNavigate()
  const { hasPermission, user } = useAuth()
  const canEdit = hasPermission('household.edit')
  const [page, setPage] = useState(1)
  const [removing, setRemoving] = useState<Household | null>(null)
  const { data, isLoading, refetch } = useHouseholds(page)
  const remove = useDeleteHousehold()

  if (!isLoading && !data) return <LoadError what="households" onRetry={() => void refetch()} />

  const columns: Column<Household>[] = [
    {
      key: 'head',
      header: 'Head of household',
      render: (h) => (
        <Link to={`/households/${h.id}`} className={styles.link}>
          {h.head_name ?? 'Not set'}
        </Link>
      ),
    },
    { key: 'lga', header: 'LGA', render: (h) => <Place lga={h.lga} ward={h.ward} /> },
    { key: 'members', header: 'Members', align: 'right', render: (h) => count(h.members?.length) },
    { key: 'registered', header: 'Registered', render: (h) => formatDay(h.registration_date) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (h) => (
        <Menu
          label={`Actions for the household of ${h.head_name ?? 'no head'}`}
          actions={[
            { label: 'Open', icon: Eye, onSelect: () => navigate(`/households/${h.id}`) },
            ...(canEdit && user?.mda?.id === h.owner_mda_id
              ? [{ label: 'Delete', icon: Trash2, danger: true, onSelect: () => setRemoving(h) }]
              : []),
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <ListTable
        caption="Households"
        columns={columns}
        rows={data?.items ?? []}
        getRowId={(h) => h.id}
        loading={isLoading}
        server={{
          page,
          perPage: data?.pagination?.per_page ?? PER_PAGE,
          total: data?.pagination?.total ?? 0,
          onPage: setPage,
        }}
        empty={<Blank icon={House} title="No households yet" />}
      />
      <ConfirmDialog
        open={removing !== null}
        danger
        title="Delete this household?"
        confirmLabel="Delete"
        loading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id, { onSettled: () => setRemoving(null) })}
      >
        Its members stay registered.
      </ConfirmDialog>
    </>
  )
}

/* ------------------------------------------------------------------- uploads */

const NEXT: Partial<Record<ImportBatch['status'], string>> = {
  mapping_required: 'Match columns',
  preview_ready: 'Review',
}

function UploadsPanel({ upload }: { upload?: ReactNode }) {
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const q = useDebounced(typed.trim())
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const { data, isLoading, refetch } = useImportSearch({ page, per_page: PER_PAGE, status, q })

  if (!isLoading && !data) return <LoadError what="uploads" onRetry={() => void refetch()} />

  const columns: Column<ImportBatch>[] = [
    {
      key: 'file',
      header: 'File',
      render: (b) => (
        <TwoLine main={b.original_filename} sub={REGISTRATION_SOURCE_LABELS[b.source] ?? sentence(b.source)} />
      ),
    },
    { key: 'uploaded', header: 'Uploaded', render: (b) => formatDay(b.created_at) },
    {
      key: 'rows',
      header: 'Rows',
      align: 'right',
      render: (b) =>
        b.status === 'mapping_required' || b.status === 'pending' ? (
          <Muted>Not read yet</Muted>
        ) : (
          count(b.summary.total_rows)
        ),
    },
    { key: 'registered', header: 'Registered', align: 'right', render: (b) => count(b.summary.committed_rows) },
    { key: 'served', header: 'Served', align: 'right', render: (b) => count(b.summary.served_rows) },
    { key: 'invalid', header: 'Not valid', align: 'right', render: (b) => count(b.summary.invalid_rows) },
    {
      key: 'status',
      header: 'Status',
      render: (b) => (
        <Badge variant={statusVariant(`batch.${b.status}`)}>{IMPORT_STATUS_LABELS[b.status] ?? sentence(b.status)}</Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (b) => (
        <Button
          size="sm"
          variant={NEXT[b.status] ? 'secondary' : 'tertiary'}
          aria-label={`${NEXT[b.status] ?? 'Open'}: ${b.original_filename}`}
          onClick={() => navigate(`/imports/${b.id}`)}
        >
          {NEXT[b.status] ?? 'Open'}
        </Button>
      ),
    },
  ]

  return (
    <>
      <PageActions>{upload}</PageActions>
      <ListTable
        caption="Uploads"
        columns={columns}
        rows={data?.items ?? []}
        getRowId={(b) => b.id}
        loading={isLoading}
        toolbar={
          <>
            <SearchBox
              label="Search files"
              value={typed}
              onChange={(value) => {
                setTyped(value)
                setPage(1)
              }}
            />
            <FilterSelect
              label="All statuses"
              options={Object.entries(IMPORT_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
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
          onClear:
            q !== '' || status !== ''
              ? () => {
                  setTyped('')
                  setStatus('')
                  setPage(1)
                }
              : undefined,
        }}
        empty={<Blank icon={FileUp} title="No uploads yet" action={upload} />}
      />
    </>
  )
}

/**
 * The people and households this organisation registered, and the files they came in.
 * There is no form to type a person in: every record arrives in an upload (Decisions §9).
 */
export function MdaBeneficiariesPage() {
  const startNew = useStartNew()
  const [params] = useSearchParams()
  const { hasPermission } = useAuth()
  const canView = hasPermission('beneficiary.view')
  const canUpload = hasPermission('beneficiary.create')
  const { data: unfinished } = useUploadsToFinish(canView)
  const [uploading, setUploading] = useState(startNew && canUpload)

  if (!canView) return <NoAccess>You do not have permission to view beneficiaries</NoAccess>

  const upload = canUpload && (
    <Button leftIcon={FileUp} onClick={() => setUploading(true)}>
      Upload file
    </Button>
  )

  return (
    <>
      <Page
        label="Beneficiaries"
        tabs={[
          { id: 'people', label: 'People', content: <PeoplePanel upload={upload} /> },
          ...(hasPermission('household.view')
            ? [{ id: 'households', label: 'Households', content: <HouseholdsPanel /> }]
            : []),
          { id: 'imports', label: 'Uploads', count: unfinished, content: <UploadsPanel upload={upload} /> },
        ]}
      />
      {uploading && (
        <UploadModal activityId={params.get('activity') ?? undefined} onClose={() => setUploading(false)} />
      )}
    </>
  )
}
