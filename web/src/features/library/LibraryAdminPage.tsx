import { useState } from 'react'
import { BookOpen, ExternalLink, Eye, EyeOff, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Muted, NoAccess, PageActions, Who } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import type { MenuAction } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { LibraryFormModal } from './LibraryFormModal'
import { fileKindLabel, formatBytes } from './format'
import { useDeleteResource, useLibraryAdmin, useResourceStatus } from './hooks'
import type { LibraryCategory, LibraryResource } from './types'
import consolePage from '@/features/console/console.module.css'

const STATUSES = [
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Withdrawn' },
]
const STATUS_VARIANT = { published: 'success', draft: 'warning', archived: 'neutral' } as const

/**
 * Resource library administration (FR-RES-02/03).
 *
 * Everything here is one click from being public, so the status has its own column and
 * the public page is one click away.
 */
export function LibraryAdminPage() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('library.view')
  const canCreate = hasPermission('library.create')
  const canEdit = hasPermission('library.edit')

  const { data, isLoading, refetch } = useLibraryAdmin(canView)
  const statusMutation = useResourceStatus()
  const deleteMutation = useDeleteResource()

  const [form, setForm] = useState<{ open: boolean; resource: LibraryResource | null }>({ open: false, resource: null })
  const [confirmDelete, setConfirmDelete] = useState<LibraryResource | null>(null)

  if (!canView) return <NoAccess>You do not have permission to manage the resource library.</NoAccess>
  if (!isLoading && !data) return <LoadError what="resources" onRetry={() => void refetch()} />

  const categories: LibraryCategory[] = Object.entries(data?.categories ?? {}).map(([key, label]) => ({ key, label }))

  const columns: Column<LibraryResource>[] = [
    {
      key: 'title',
      header: 'Title',
      render: (r) => (
        <Who
          icon={r.kind === 'file' ? FileText : ExternalLink}
          name={r.title}
          sub={
            r.kind === 'file' ? `${fileKindLabel(r.original_filename)} · ${formatBytes(r.size_bytes)}` : 'Website link'
          }
        />
      ),
    },
    { key: 'category', header: 'Category', render: (r) => r.category_label },
    { key: 'key', header: 'Key document', render: (r) => (r.featured ? 'Yes' : <Muted>No</Muted>) },
    { key: 'published', header: 'Published', render: (r) => formatDay(r.published_at) || <Muted>Never</Muted> },
    {
      key: 'downloads',
      header: 'Downloads',
      align: 'right',
      render: (r) => (r.kind === 'file' ? r.download_count.toLocaleString() : ''),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={STATUS_VARIANT[r.status]}>{STATUSES.find((s) => s.value === r.status)?.label}</Badge>
      ),
    },
  ]

  if (canEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => {
        const actions: MenuAction[] = [
          { label: 'Edit', icon: Pencil, onSelect: () => setForm({ open: true, resource: r }) },
          r.status === 'published'
            ? {
                label: 'Withdraw from public page',
                icon: EyeOff,
                onSelect: () => statusMutation.mutate({ id: r.id, status: 'archived' }),
              }
            : {
                label: 'Publish',
                icon: Eye,
                onSelect: () => statusMutation.mutate({ id: r.id, status: 'published' }),
              },
          { label: 'Remove', icon: Trash2, danger: true, onSelect: () => setConfirmDelete(r) },
        ]

        return <Menu label={`Actions for ${r.title}`} actions={actions} />
      },
    })
  }

  const add = canCreate && (
    <Button leftIcon={Plus} onClick={() => setForm({ open: true, resource: null })}>
      Add resource
    </Button>
  )

  return (
    <>
      <PageActions>
        <a className={consolePage.link} href="/resources" target="_blank" rel="noreferrer">
          View public page
        </a>
        {add}
      </PageActions>

      <ListTable
        caption="Resources"
        columns={columns}
        rows={data?.items ?? []}
        getRowId={(r) => r.id}
        loading={isLoading}
        search={{ label: 'Search resources', text: (r) => `${r.title} ${r.description ?? ''}` }}
        filters={[
          {
            label: 'All categories',
            options: categories.map(({ key, label }) => ({ value: key, label })),
            test: (r, value) => r.category === value,
          },
          { label: 'All statuses', options: STATUSES, test: (r, value) => r.status === value },
        ]}
        empty={<Blank icon={BookOpen} title="Nothing published yet" />}
      />

      <LibraryFormModal
        open={form.open}
        resource={form.resource}
        categories={categories}
        onClose={() => setForm({ open: false, resource: null })}
      />

      <ConfirmDialog
        open={confirmDelete !== null}
        danger
        title="Remove this resource?"
        confirmLabel="Remove"
        loading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return
          await deleteMutation.mutateAsync(confirmDelete.id)
          setConfirmDelete(null)
        }}
      >
        <>
          <strong>{confirmDelete?.title}</strong> will be removed from the library and from the public page.
          {confirmDelete?.status === 'published' && (
            <>
              {' '}
              It is currently public. If you only want to take it down, <strong>withdraw</strong> it instead — that keeps
              its download history.
            </>
          )}
        </>
      </ConfirmDialog>
    </>
  )
}
