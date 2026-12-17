import { useState } from 'react'
import { Eye, FileUp, House, Trash2 } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, NoAccess, Page } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { useStartNew } from '@/features/console/useStartNew'
import { PeoplePanel } from '@/features/registry/PeoplePanel'
import { Place } from '@/features/registry/Place'
import { UploadModal } from '@/features/registry/UploadModal'
import { UploadsPanel } from '@/features/registry/UploadsPanel'
import { useDeleteHousehold, useHouseholds } from '@/features/registry/hooks'
import type { Household } from '@/features/registry/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { useUploadsToFinish } from './hooks'
import styles from '@/features/console/console.module.css'

const PER_PAGE = 25
const count = (value: number | null | undefined) => (value ?? 0).toLocaleString()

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
