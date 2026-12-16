import { useState } from 'react'
import { ChartColumn, HandCoins, List, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Muted, Page, PageActions, Segmented, Who } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { MdaListPage } from '@/features/mdas/MdaListPage'
import type { Mda } from '@/features/mdas/types'
import { UserFormModal } from '@/features/users/UserFormModal'
import { useUsers, useUserStatus } from '@/features/users/hooks'
import type { ManagedUser } from '@/features/users/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { plural, sentence } from '@/lib/utils/text'
import { BarPanel, ChartPanel, COLOR, Stacked } from '@/features/console/charts'
import { useAdminOrganizations } from './hooks'
import type { OrganizationRow, PartnerOrganization } from './types'
import { useStartNew } from '@/features/console/useStartNew'
import styles from '@/features/console/console.module.css'

const count = (value: number) => value.toLocaleString()

/** Longest bars a chart shows; every MDA is still in the list. */
const MOST = 12

/* ---------------------------------------------------------------------- MDAs */

function MdaCharts({ rows }: { rows: OrganizationRow[] }) {
  const most = (value: (row: OrganizationRow) => number) =>
    rows
      .filter((row) => value(row) > 0)
      .sort((a, b) => value(b) - value(a))
      .slice(0, MOST)
  const active = most((row) => row.activities_total)

  return (
    <div className={styles.grid}>
      <BarPanel
        title="Programmes by MDA"
        unit="programmes"
        rows={most((row) => row.programmes_assigned).map((row) => ({ label: row.name, value: row.programmes_assigned }))}
      />
      <div className={styles.stack}>
        <ChartPanel
          title="Activities by MDA"
          table={{
            columns: ['MDA', 'Active', 'Not active'],
            rows: active.map((row) => [
              row.name,
              count(row.activities_active),
              count(row.activities_total - row.activities_active),
            ]),
          }}
        >
          <Stacked
            rows={active.map((row) => ({
              label: row.name,
              parts: [row.activities_active, row.activities_total - row.activities_active],
            }))}
            series={[
              { label: 'Active', color: COLOR.main },
              { label: 'Not active', color: COLOR.rest },
            ]}
          />
        </ChartPanel>
        <BarPanel
          title="Users by MDA"
          unit="users"
          rows={most((row) => row.users_total).map((row) => ({ label: row.name, value: row.users_total }))}
        />
      </div>
    </div>
  )
}

/**
 * The existing MDA list (create, edit, activate) with each MDA's delivery beside it. The
 * counts are a read-only roll-up; without them the list still works.
 */
function MdasPanel({ startNew }: { startNew: boolean }) {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const { data } = useAdminOrganizations(hasPermission('mda.view'))
  const [view, setView] = useState<'list' | 'charts'>('list')

  const delivery = new Map(data?.mdas.map((row) => [row.id, row]))
  const column = (key: string, header: string, text: (row: OrganizationRow) => string): Column<Mda> => ({
    key,
    header,
    align: 'right',
    render: (mda) => {
      const row = delivery.get(mda.id)
      return row ? text(row) : <Muted>…</Muted>
    },
  })

  return (
    <MdaListPage
      embedded
      startNew={startNew}
      onAssign={(mda) => navigate(`/admin/catalog?tab=assign&mda=${mda.id}`)}
      extraColumns={[
        column('users', 'Users', (row) => count(row.users_total)),
        column('programmes', 'Programmes', (row) => count(row.programmes_assigned)),
        column('activities', 'Active activities', (row) => `${count(row.activities_active)} of ${count(row.activities_total)}`),
      ]}
      above={
        data && (
          <Segmented
            label="View"
            value={view}
            onChange={setView}
            options={[
              { value: 'list', label: 'List', icon: List },
              { value: 'charts', label: 'Charts', icon: ChartColumn },
            ]}
          />
        )
      }
      instead={view === 'charts' && data ? <MdaCharts rows={data.mdas} /> : undefined}
    />
  )
}

/* ------------------------------------------------------------------ partners */

/** Partner accounts with the delivery they fund. The accounts are ordinary users. */
function PartnersPanel({ startNew }: { startNew: boolean }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('user.create')
  const canEdit = hasPermission('user.edit')

  const { data, isLoading, refetch } = useAdminOrganizations()
  const users = useUsers(hasPermission('user.view'))
  const status = useUserStatus()
  const [form, setForm] = useState<{ open: boolean; user: ManagedUser | null }>({
    open: startNew && canCreate,
    user: null,
  })

  const [suspending, setSuspending] = useState<PartnerOrganization | null>(null)

  if (!isLoading && !data) return <LoadError what="development partners" onRetry={() => void refetch()} />

  function menu(partner: PartnerOrganization) {
    const account = users.data?.find((user) => user.id === partner.id)
    if (!canEdit || !account) return null
    return (
      <Menu
        label={`Actions for ${partner.name}`}
        actions={[
          { label: 'Edit', onSelect: () => setForm({ open: true, user: account }) },
          partner.is_active
            ? {
                label: 'Suspend',
                danger: true,
                onSelect: () => setSuspending(partner),
              }
            : {
                label: 'Activate',
                onSelect: () => status.mutate({ id: partner.id, action: 'activate' }),
              },
        ]}
      />
    )
  }

  const columns: Column<PartnerOrganization>[] = [
    { key: 'name', header: 'Name', render: (p) => <Who name={p.name} sub={p.email} /> },
    { key: 'programmes', header: 'Programmes', align: 'right', render: (p) => count(p.funded_programmes) },
    { key: 'activities', header: 'Activities', align: 'right', render: (p) => count(p.funded_activities) },
    { key: 'mdas', header: 'Working with', render: (p) => plural(p.implementing_mdas, 'MDA') },
    { key: 'status', header: 'Status', render: (p) => <Badge variant={statusVariant(p.status)}>{sentence(p.status)}</Badge> },
    { key: 'actions', header: '', align: 'right', render: menu },
  ]

  const newPartner = canCreate && (
    <Button leftIcon={Plus} onClick={() => setForm({ open: true, user: null })}>
      New partner
    </Button>
  )

  return (
    <>
      <PageActions>{newPartner}</PageActions>
      <ListTable
        caption="Development partners"
        columns={columns}
        rows={data?.partners ?? []}
        getRowId={(partner) => partner.id}
        loading={isLoading}
        search={{ label: 'Search partners', text: (partner) => `${partner.name} ${partner.email}` }}
        empty={<Blank icon={HandCoins} title="No development partners yet" action={newPartner} />}
      />
      <UserFormModal
        open={form.open}
        user={form.user}
        roleKey="development_partner"
        onClose={() => setForm({ open: false, user: null })}
      />
      <ConfirmDialog
        open={suspending !== null}
        danger
        title="Suspend this partner?"
        confirmLabel="Suspend"
        loading={status.isPending}
        onCancel={() => setSuspending(null)}
        onConfirm={() =>
          suspending &&
          status.mutate({ id: suspending.id, action: 'suspend' }, { onSettled: () => setSuspending(null) })
        }
      >
        <strong>{suspending?.name}</strong> will be signed out and unable to sign in until reactivated.
      </ConfirmDialog>
    </>
  )
}

/** MDAs and the development partners that fund them. */
export function AdminOrganizationPage() {
  const startNew = useStartNew()

  return (
    <Page
      label="Organizations"
      tabs={[
        { id: 'mdas', label: 'MDAs', content: <MdasPanel startNew={startNew} /> },
        { id: 'partners', label: 'Development partners', content: <PartnersPanel startNew={startNew} /> },
      ]}
    />
  )
}
