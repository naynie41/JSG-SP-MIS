import { useState } from 'react'
import { Archive, ChartColumn, LibraryBig, List, Pencil, Plus, Building2 } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Muted, NoAccess, Page, PageActions, Segmented } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { ProgrammeApprovalsPanel } from '@/features/programmes/ProgrammeApprovalsPanel'
import { ProgrammeFormModal } from '@/features/programmes/ProgrammeFormModal'
import { useAllProgrammes, useArchiveProgramme, useProgrammes } from '@/features/programmes/hooks'
import type { Programme } from '@/features/programmes/types'
import { monthLong, monthShort } from '@/features/reports/charts/geometry'
import { useAuth } from '@/lib/auth/AuthProvider'
import { groupBy } from '@/lib/utils/groupBy'
import { sentence } from '@/lib/utils/text'
import { AdminAssignmentsPanel } from './AdminAssignmentsPanel'
import { BarPanel, ChartPanel, Columns } from '@/features/console/charts'
import { useStartNew } from '@/features/console/useStartNew'
import styles from '@/features/console/console.module.css'

const count = (value: number) => value.toLocaleString()

const FOR = [
  { value: 'individual', label: 'Individuals' },
  { value: 'household', label: 'Households' },
]
const STATUSES = ['draft', 'active', 'closed', 'archived'].map((value) => ({ value, label: sentence(value) }))

/** The last twelve months as 'YYYY-MM', oldest first. */
function lastYear(): string[] {
  const now = new Date()
  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(now.getFullYear(), now.getMonth() - 11 + index, 1)
    return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  })
}

function CatalogCharts({ programmes }: { programmes: Programme[] }) {
  const used = programmes
    .filter((programme) => (programme.mdas_count ?? 0) > 0)
    .sort((a, b) => (b.mdas_count ?? 0) - (a.mdas_count ?? 0))
    .slice(0, 12)
  const months = lastYear().map((month) => ({
    month,
    added: programmes.filter((programme) => programme.created_at?.startsWith(month)).length,
  }))
  const benefits = [...groupBy(programmes, (programme) => programme.benefit_category?.trim() || 'Not set')]
    .map(([benefit, entries]) => ({ label: sentence(benefit), value: entries.length }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12)

  return (
    <div className={styles.grid}>
      <BarPanel
        title="Most used programmes"
        unit="MDAs"
        rows={used.map((programme) => ({ label: programme.name, value: programme.mdas_count ?? 0 }))}
      />
      <div className={styles.stack}>
        <ChartPanel
          title="Programmes added"
          note="Last 12 months"
          table={{ columns: ['Month', 'Programmes'], rows: months.map((row) => [monthLong(row.month), count(row.added)]) }}
        >
          <Columns
            unit="programmes"
            height={150}
            points={months.map((row) => ({
              key: row.month,
              label: monthShort(row.month),
              title: monthLong(row.month),
              value: row.added,
            }))}
          />
        </ChartPanel>
        <BarPanel title="Programmes by benefit" unit="programmes" rows={benefits} />
      </div>
    </div>
  )
}

/** The whole catalogue and how widely each programme is used. */
function ProgrammesPanel({ startNew }: { startNew: boolean }) {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canView = hasPermission('programme.view')
  const canCreate = hasPermission('programme.create')
  const canEdit = hasPermission('programme.edit')

  const { data: programmes = [], isLoading, error, refetch } = useAllProgrammes(canView)
  const archive = useArchiveProgramme()
  const [view, setView] = useState<'list' | 'charts'>('list')
  const [form, setForm] = useState<{ open: boolean; programme: Programme | null }>({
    open: startNew && canCreate,
    programme: null,
  })
  const [archiving, setArchiving] = useState<Programme | null>(null)

  if (!canView) return <NoAccess>You do not have permission to view programmes.</NoAccess>
  if (error) return <LoadError what="programmes" onRetry={() => void refetch()} />

  const columns: Column<Programme>[] = [
    {
      key: 'name',
      header: 'Programme',
      render: (p) => (
        <Link to={`/programmes/${p.id}`} className={styles.link}>
          {p.name}
        </Link>
      ),
    },
    { key: 'type', header: 'For', render: (p) => (p.type === 'household' ? 'Households' : 'Individuals') },
    {
      key: 'benefit',
      header: 'Benefit',
      render: (p) => (p.benefit_category ? sentence(p.benefit_category) : <Muted>Not set</Muted>),
    },
    { key: 'mdas', header: 'MDAs', align: 'right', render: (p) => count(p.mdas_count ?? 0) },
    { key: 'activities', header: 'Activities', align: 'right', render: (p) => count(p.activities_count ?? 0) },
    {
      key: 'status',
      header: 'Status',
      render: (p) =>
        p.approval_status === 'approved' ? (
          <Badge variant={statusVariant(`programme.${p.status}`)}>{sentence(p.status)}</Badge>
        ) : (
          <Badge variant={statusVariant(`approval.${p.approval_status}`)}>
            {p.approval_status === 'pending' ? 'Waiting for approval' : 'Sent back'}
          </Badge>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (p) =>
        canEdit && p.status !== 'archived' ? (
          <Menu
            label={`Actions for ${p.name}`}
            actions={[
              { label: 'Edit', icon: Pencil, onSelect: () => setForm({ open: true, programme: p }) },
              { label: 'Assign to MDAs', icon: Building2, onSelect: () => navigate('/admin/catalog?tab=assign') },
              { label: 'Archive', icon: Archive, danger: true, onSelect: () => setArchiving(p) },
            ]}
          />
        ) : null,
    },
  ]

  const newProgramme = canCreate && (
    <Button leftIcon={Plus} onClick={() => setForm({ open: true, programme: null })}>
      New programme
    </Button>
  )

  return (
    <>
      <PageActions>{newProgramme}</PageActions>

      {programmes.length > 0 && (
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

      {view === 'charts' ? (
        <CatalogCharts programmes={programmes} />
      ) : (
        <ListTable
          caption="Programmes"
          columns={columns}
          rows={programmes}
          getRowId={(p) => p.id}
          loading={isLoading}
          search={{ label: 'Search programmes', text: (p) => `${p.name} ${p.benefit_category ?? ''}` }}
          filters={[
            {
              label: 'Used or not',
              options: [
                { value: 'used', label: 'In use' },
                { value: 'unused', label: 'Not in use' },
              ],
              test: (p, use) => (p.mdas_count ?? 0) > 0 === (use === 'used'),
            },
            { label: 'For anyone', options: FOR, test: (p, type) => p.type === type },
            { label: 'All statuses', options: STATUSES, test: (p, status) => p.status === status },
          ]}
          empty={<Blank icon={LibraryBig} title="No programmes yet" action={newProgramme} />}
        />
      )}

      {/* The form reads its starting values once, so it is remounted per programme. */}
      <ProgrammeFormModal
        key={form.programme?.id ?? 'new'}
        open={form.open}
        programme={form.programme}
        onClose={() => setForm({ open: false, programme: null })}
      />

      <ConfirmDialog
        open={archiving !== null}
        danger
        title="Archive this programme?"
        confirmLabel="Archive"
        loading={archive.isPending}
        onCancel={() => setArchiving(null)}
        onConfirm={() => archiving && archive.mutate(archiving.id, { onSettled: () => setArchiving(null) })}
      >
        No new activity can be created under <strong>{archiving?.name}</strong>. Its history is kept.
      </ConfirmDialog>
    </>
  )
}

/** The state programme catalogue, who may deliver what, and programmes MDAs propose. */
export function AdminCatalogPage() {
  const startNew = useStartNew()
  const [params] = useSearchParams()
  const { hasPermission } = useAuth()
  const { data: waiting } = useProgrammes({ approval: 'pending', per_page: 100 }, hasPermission('programme.approve'))
  const queue = waiting?.pagination?.total ?? waiting?.items.length ?? 0

  return (
    <Page
      label="Programme catalog"
      tabs={[
        { id: 'programmes', label: 'Programmes', content: <ProgrammesPanel startNew={startNew} /> },
        {
          id: 'assign',
          label: 'Assign to MDAs',
          content: <AdminAssignmentsPanel startWith={params.get('mda') ?? undefined} />,
        },
        {
          id: 'approvals',
          // The count rides on the tab: an unopened queue stalls that MDA's programme.
          label: queue > 0 ? `Approvals (${queue})` : 'Approvals',
          content: <ProgrammeApprovalsPanel />,
        },
      ]}
    />
  )
}
