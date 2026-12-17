import { useState } from 'react'
import type { ReactNode } from 'react'
import { FileUp } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, FilterSelect, ListTable, LoadError, Muted, PageActions, SearchBox, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { useMdas } from '@/features/mdas/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useDebounced } from '@/lib/hooks/useDebounced'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { IMPORT_STATUS_LABELS, REGISTRATION_SOURCE_LABELS } from './constants'
import { useImportSearch } from './hooks'
import type { ImportBatch } from './types'

const PER_PAGE = 25
const count = (value: number | null | undefined) => (value ?? 0).toLocaleString()

const NEXT: Partial<Record<ImportBatch['status'], string>> = {
  mapping_required: 'Match columns',
  preview_ready: 'Review',
}

/** The files people arrived in, and how far each one got. */
export function UploadsPanel({ upload }: { upload?: ReactNode }) {
  const navigate = useNavigate()
  const { hasPermission, user } = useAuth()
  const acrossMdas = !user?.mda
  // Someone who may not upload has nothing to finish, only something to read.
  const next = (b: ImportBatch) => (hasPermission('beneficiary.create') ? NEXT[b.status] : undefined)
  const { data: mdas } = useMdas(acrossMdas && hasPermission('mda.view'))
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
    ...(acrossMdas
      ? [
          {
            key: 'mda',
            header: 'Uploaded by',
            render: (b: ImportBatch) =>
              mdas?.find((mda) => mda.id === b.owner_mda_id)?.name ?? <Muted>Not available</Muted>,
          },
        ]
      : []),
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
          variant={next(b) ? 'secondary' : 'tertiary'}
          aria-label={`${next(b) ?? 'Open'}: ${b.original_filename}`}
          onClick={() => navigate(`/imports/${b.id}`)}
        >
          {next(b) ?? 'Open'}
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
