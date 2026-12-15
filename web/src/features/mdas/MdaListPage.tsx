import { useState } from 'react'
import type { ReactNode } from 'react'
import { Ban, Building2, CheckCircle2, LibraryBig, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Blank, ListTable, LoadError, Muted, NoAccess, PageActions, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import type { MenuAction } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { useAuth } from '@/lib/auth/AuthProvider'
import { sentence } from '@/lib/utils/text'
import { MdaFormModal } from './MdaFormModal'
import { AGENCY_TYPE_LABELS } from './agency'
import { useMdaStatus, useMdas } from './hooks'
import type { Mda } from './types'

export interface MdaListPageProps {
  /** Rendered inside a host page that owns the heading (the administration console).
   *  Suppresses this page's own title so the document keeps a single h1. */
  embedded?: boolean
  /** Open on an empty create form. */
  startNew?: boolean
  /** Columns the host adds after Contact, e.g. the console's delivery counts. */
  extraColumns?: Column<Mda>[]
  /** Adds "Assign programmes" to each row's menu. */
  onAssign?: (mda: Mda) => void
  /** Shown above the list, once there is one. */
  above?: ReactNode
  /** Replaces the list while keeping the page's actions, e.g. with charts. */
  instead?: ReactNode
}

const TYPES = Object.entries(AGENCY_TYPE_LABELS).map(([value, label]) => ({ value, label }))
const STATUSES = ['active', 'inactive'].map((value) => ({ value, label: sentence(value) }))

/**
 * The organizations that deliver. Government bodies and implementing partners share this
 * list, so every row says which it is (Decisions §11).
 */
export function MdaListPage({
  embedded = false,
  startNew = false,
  extraColumns = [],
  onAssign,
  above,
  instead,
}: MdaListPageProps = {}) {
  const { hasPermission } = useAuth()
  const canView = hasPermission('mda.view')
  const canCreate = hasPermission('mda.create')
  const canEdit = hasPermission('mda.edit')

  const { data: mdas = [], isLoading, error, refetch } = useMdas(canView)
  const statusMutation = useMdaStatus()

  const [formState, setFormState] = useState<{ open: boolean; mda: Mda | null }>({
    open: startNew && canCreate,
    mda: null,
  })
  const [confirm, setConfirm] = useState<{ mda: Mda; action: 'activate' | 'deactivate' } | null>(null)

  if (!canView) return <NoAccess>You do not have permission to view MDAs.</NoAccess>

  function buildActions(mda: Mda): MenuAction[] {
    return [
      { label: 'Edit', icon: Pencil, onSelect: () => setFormState({ open: true, mda }) },
      ...(onAssign ? [{ label: 'Assign programmes', icon: LibraryBig, onSelect: () => onAssign(mda) }] : []),
      mda.status === 'active'
        ? { label: 'Deactivate', icon: Ban, danger: true, onSelect: () => setConfirm({ mda, action: 'deactivate' }) }
        : { label: 'Activate', icon: CheckCircle2, onSelect: () => setConfirm({ mda, action: 'activate' }) },
    ]
  }

  const columns: Column<Mda>[] = [
    { key: 'name', header: 'Name', render: (m) => <TwoLine main={m.name} sub={AGENCY_TYPE_LABELS[m.type]} /> },
    {
      key: 'contact',
      header: 'Contact',
      render: (m) =>
        m.contact_person || m.contact_email ? (
          <TwoLine main={m.contact_person ?? m.contact_email} sub={m.contact_person && m.contact_email} />
        ) : (
          <Muted>None</Muted>
        ),
    },
    ...extraColumns,
    {
      key: 'status',
      header: 'Status',
      render: (m) => <Badge variant={statusVariant(m.status)}>{sentence(m.status)}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (m) => (canEdit ? <Menu label={`Actions for ${m.name}`} actions={buildActions(m)} /> : null),
    },
  ]

  const newMda = canCreate && (
    <Button leftIcon={Plus} onClick={() => setFormState({ open: true, mda: null })}>
      New MDA
    </Button>
  )

  return (
    <>
      {!embedded && <h1 className="sr-only">MDAs</h1>}
      <PageActions>{newMda}</PageActions>

      {mdas.length > 0 && above}
      {error ? (
        <LoadError what="MDAs" onRetry={() => void refetch()} />
      ) : (
        (instead ?? (
          <ListTable
            caption="MDAs"
            columns={columns}
            rows={mdas}
            getRowId={(m) => m.id}
            loading={isLoading}
            search={{ label: 'Search MDAs', text: (m) => `${m.name} ${m.contact_person ?? ''} ${m.contact_email ?? ''}` }}
            filters={[
              { label: 'All types', options: TYPES, test: (m, type) => m.type === type },
              { label: 'All statuses', options: STATUSES, test: (m, status) => m.status === status },
            ]}
            empty={<Blank icon={Building2} title="No MDAs yet" action={newMda} />}
          />
        ))
      )}

      <MdaFormModal
        open={formState.open}
        mda={formState.mda}
        onClose={() => setFormState({ open: false, mda: null })}
      />

      <ConfirmDialog
        open={confirm !== null}
        danger={confirm?.action === 'deactivate'}
        title={confirm?.action === 'deactivate' ? 'Deactivate this MDA?' : 'Activate this MDA?'}
        confirmLabel={confirm?.action === 'deactivate' ? 'Deactivate' : 'Activate'}
        loading={statusMutation.isPending}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (!confirm) return
          await statusMutation.mutateAsync({ id: confirm.mda.id, action: confirm.action })
          setConfirm(null)
        }}
      >
        {confirm?.action === 'deactivate' ? (
          <>
            <strong>{confirm.mda.name}</strong> can no longer be given new assignments. You can reactivate it later.
          </>
        ) : (
          <>
            <strong>{confirm?.mda.name}</strong> can be given assignments again.
          </>
        )}
      </ConfirmDialog>
    </>
  )
}
