import { useState } from 'react'
import { FileText, Upload } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, PageActions, Who } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { FileField } from '@/components/Field/FileField'
import { SelectField } from '@/components/Field/SelectField'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { Modal } from '@/components/Modal/Modal'
import { useToast } from '@/components/Toast/ToastProvider'
import { formatDay } from '@/lib/utils/datetime'
import { ApiError } from '@/types/api'
import { documentApi } from './api'
import { DOCUMENT_TYPE_OPTIONS } from './constants'
import { useDeleteDocument, useDocuments, useUploadDocument } from './hooks'
import type { BeneficiaryDocument } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const typeName = (type: string) => DOCUMENT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type

/** The papers behind a person's record (FR-REG-07). */
export function DocumentsPanel({ beneficiaryId, canManage }: { beneficiaryId: string; canManage: boolean }) {
  const toast = useToast()
  const { data, isLoading, refetch } = useDocuments(beneficiaryId)
  const upload = useUploadDocument(beneficiaryId)
  const remove = useDeleteDocument(beneficiaryId)
  const [adding, setAdding] = useState(false)
  const [type, setType] = useState('national_id')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<BeneficiaryDocument | null>(null)

  if (!isLoading && !data) return <LoadError what="documents" onRetry={() => void refetch()} />

  function open() {
    setFile(null)
    setError(null)
    setAdding(true)
  }

  async function save() {
    if (!file) return setError('Choose a file')
    setError(null)
    try {
      await upload.mutateAsync({ file, documentType: type })
      setAdding(false)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'The upload failed. Please try again')
    }
  }

  const add = canManage && (
    <Button leftIcon={Upload} onClick={open}>
      Add document
    </Button>
  )

  const columns: Column<BeneficiaryDocument>[] = [
    {
      key: 'name',
      header: 'Document',
      render: (doc) => <Who icon={FileText} name={doc.original_filename} sub={typeName(doc.document_type)} />,
    },
    { key: 'size', header: 'Size', render: (doc) => formatSize(doc.size_bytes) },
    { key: 'added', header: 'Added', render: (doc) => formatDay(doc.created_at, 'Not recorded') },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (doc) => (
        <span className={styles.actions}>
          {canManage && (
            <Button
              size="sm"
              variant="tertiary"
              aria-label={`Delete ${doc.original_filename}`}
              onClick={() => setDeleting(doc)}
            >
              Delete
            </Button>
          )}
          <Button
            size="sm"
            variant="tertiary"
            aria-label={`Download ${doc.original_filename}`}
            onClick={() =>
              documentApi.download(doc).catch(() => toast.error('Could not download the document', 'Please try again'))
            }
          >
            Download
          </Button>
        </span>
      ),
    },
  ]

  return (
    <>
      {(data?.length ?? 0) > 0 && <PageActions>{add}</PageActions>}
      <ListTable
        caption="Documents"
        columns={columns}
        rows={data ?? []}
        getRowId={(doc) => doc.id}
        loading={isLoading}
        empty={<Blank icon={FileText} title="No documents yet" action={add} />}
      />

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add document"
        footer={
          <>
            <Button variant="tertiary" onClick={() => setAdding(false)} disabled={upload.isPending}>
              Cancel
            </Button>
            <Button onClick={() => void save()} loading={upload.isPending}>
              Add document
            </Button>
          </>
        }
      >
        <div className={layout.form}>
          {error && (
            <p className={layout.alert} role="alert">
              {error}
            </p>
          )}
          <SelectField
            label="Type"
            options={DOCUMENT_TYPE_OPTIONS}
            value={type}
            onChange={(event) => setType(event.target.value)}
          />
          <FileField
            label="File"
            required
            helper="PDF, JPG or PNG, up to 5 MB"
            onFilesSelected={(files) => setFile(files[0] ?? null)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        danger
        title={`Delete ${deleting?.original_filename ?? 'this document'}?`}
        confirmLabel="Delete"
        loading={remove.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })
        }
      >
        It will no longer be on this person's record
      </ConfirmDialog>
    </>
  )
}
