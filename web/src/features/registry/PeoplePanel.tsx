import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChartColumn, Eye, List, Pencil, Trash2, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import {
  Blank,
  FilterSelect,
  ListTable,
  LoadError,
  Loading,
  Muted,
  PageActions,
  Panel,
  SearchBox,
  Segmented,
} from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { DataTableExport } from '@/components/DataTable/DataTableExport'
import { Menu } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { Meters } from '@/features/console/charts'
import { AgePanel, GenderSplit, GrowthPanel, LgaPanel, SourceSplit } from '@/features/console/figures'
import { useDashboard } from '@/features/dashboard/hooks'
import { useMdas } from '@/features/mdas/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useDebounced } from '@/lib/hooks/useDebounced'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { GENDER_LABELS, LGA_OPTIONS, REGISTRATION_SOURCE_LABELS, STATUS_OPTIONS } from './constants'
import { EditBeneficiaryModal } from './EditBeneficiaryModal'
import { useBeneficiaries, useDeleteBeneficiary } from './hooks'
import { Place } from './Place'
import type { Beneficiary } from './types'
import styles from '@/features/console/console.module.css'

const PER_PAGE = 25
const GENDERS = Object.entries(GENDER_LABELS).map(([value, label]) => ({ value, label }))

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
  const { data: mdas } = useMdas(!user?.mda && hasPermission('mda.view'))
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
    // Only a reader who sees every organisation needs telling whose record it is.
    ...(user?.mda
      ? []
      : [
          {
            key: 'owner',
            header: 'Registered by',
            render: (b: Beneficiary) => mdas?.find((mda) => mda.id === b.owner_mda_id)?.name ?? <Muted>Not available</Muted>,
          },
        ]),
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

/** The registry as the reader may see it, as a list or as charts. */
export function PeoplePanel({ upload }: { upload?: ReactNode }) {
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
