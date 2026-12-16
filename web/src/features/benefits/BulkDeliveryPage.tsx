import { useState } from 'react'
import { ArrowRight, TableProperties } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Loading, Muted, NoAccess, Panel, Stats } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { FileField } from '@/components/Field/FileField'
import { SelectField } from '@/components/Field/SelectField'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { DetailPage } from '@/features/console/Detail'
import { useBack } from '@/features/console/useBack'
import { useActivities, useProgrammes } from '@/features/programmes/hooks'
import { IMPORT_STATUS_LABELS } from '@/features/registry/constants'
import { useAuth } from '@/lib/auth/AuthProvider'
import { plural, sentence } from '@/lib/utils/text'
import { ApiError } from '@/types/api'
import { useBenefitImport, useConfirmBenefitImport, useUploadBenefitImport } from './hooks'
import type { BenefitImportRow } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

const COLUMNS: Column<BenefitImportRow>[] = [
  { key: 'row', header: 'Row', render: (row) => `Row ${row.row_number}` },
  {
    key: 'person',
    header: 'Person',
    render: (row) =>
      row.resolved_beneficiary_id ? (
        <Link to={`/beneficiaries/${row.resolved_beneficiary_id}`} className={styles.link}>
          Open the person
        </Link>
      ) : (
        <Muted>Not found</Muted>
      ),
  },
  {
    key: 'result',
    header: 'Result',
    render: (row) => (
      <Badge variant={statusVariant(row.is_valid ? 'import.valid' : 'import.error')}>{row.is_valid ? 'Ready' : 'Error'}</Badge>
    ),
  },
  {
    key: 'eligibility',
    header: 'Eligibility',
    render: (row) => (row.eligibility_flagged ? <Badge variant="warning">Check</Badge> : <Muted>No concerns</Muted>),
  },
  {
    key: 'problems',
    header: 'Problems',
    render: (row) =>
      row.errors.length > 0 ? row.errors.map(({ message }) => message).join(', ') : <Muted>None</Muted>,
  },
]

/** Choose the activity and the file. The people must already be registered. */
function UploadForm({ onUploaded }: { onUploaded: (batchId: string) => void }) {
  const [programmeId, setProgrammeId] = useState('')
  const [activityId, setActivityId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const programmes = useProgrammes({ status: 'active' })
  const activities = useActivities(programmeId || undefined, programmeId !== '')
  const upload = useUploadBenefitImport()

  async function submit() {
    if (!activityId) return setError('Choose an activity')
    if (!file) return setError('Choose a file')
    setError(null)
    try {
      onUploaded((await upload.mutateAsync({ activityId, file })).id)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Upload failed. Please try again')
    }
  }

  return (
    <Panel title="Delivery list">
      <div className={styles.form}>
        {(error || programmes.isError || activities.isError) && (
          <p className={layout.alert} role="alert">
            {error ?? 'The programmes or activities could not be loaded. Reload the page to try again'}
          </p>
        )}
        <SelectField
          label="Programme"
          required
          placeholder="Choose a programme"
          options={(programmes.data?.items ?? []).map((p) => ({ value: p.id, label: p.name }))}
          value={programmeId}
          onChange={(event) => {
            setProgrammeId(event.target.value)
            setActivityId('')
          }}
        />
        <SelectField
          label="Activity"
          required
          placeholder="Choose an activity"
          options={(activities.data?.items ?? []).map((a) => ({ value: a.id, label: a.name }))}
          value={activityId}
          disabled={!programmeId}
          onChange={(event) => setActivityId(event.target.value)}
        />
        <FileField
          label="File"
          accept=".csv,.xlsx,.xls"
          helper="Excel or CSV. Columns: nin, bvn or beneficiary_id, then benefit_type, quantity, monetary_value (in kobo), delivery_date, verification_method"
          onFilesSelected={(files) => setFile(files[0] ?? null)}
        />
        <Button onClick={() => void submit()} loading={upload.isPending}>
          Upload and check
        </Button>
      </div>
    </Panel>
  )
}

/** Record many deliveries at once from a file. It records deliveries, never people. */
export function BulkDeliveryPage() {
  const { hasPermission } = useAuth()
  const canRecord = hasPermission('benefit.create')
  const back = useBack(
    { label: 'Deliveries', to: '/mda/service-delivery' },
    { label: 'Programmes', to: '/programmes' },
  )
  const [batchId, setBatchId] = useState<string>()
  const [confirming, setConfirming] = useState(false)
  const { data: batch, isLoading, refetch } = useBenefitImport(batchId, canRecord)
  const confirm = useConfirmBenefitImport()

  if (!canRecord) return <NoAccess>You do not have permission to record deliveries</NoAccess>

  if (!batchId) {
    return (
      <DetailPage title="Upload deliveries" back={back}>
        <UploadForm onUploaded={setBatchId} />
      </DetailPage>
    )
  }
  if (isLoading) return <Loading label="Checking the file" />
  if (!batch) return <LoadError what="this list" onRetry={() => void refetch()} />

  const { status, summary } = batch
  const ready = status === 'preview_ready'

  return (
    <DetailPage
      title={batch.original_filename}
      back={back}
      badges={<Badge variant={statusVariant(`batch.${status}`)}>{IMPORT_STATUS_LABELS[status] ?? sentence(status)}</Badge>}
      actions={
        ready ? (
          <Button
            rightIcon={ArrowRight}
            loading={confirm.isPending}
            disabled={summary.valid_rows === 0}
            onClick={() => setConfirming(true)}
          >
            Save deliveries
          </Button>
        ) : (
          (status === 'completed' || status === 'failed') && (
            <Button variant="tertiary" onClick={() => setBatchId(undefined)}>
              Upload another list
            </Button>
          )
        )
      }
    >
      {batch.error && (
        <p className={styles.alert} role="alert">
          {batch.error}
        </p>
      )}
      {status === 'pending' || status === 'processing' || status === 'committing' ? (
        <Loading label={status === 'committing' ? 'Saving deliveries' : 'Checking the file'} />
      ) : (
        <>
          <Stats
            label="Delivery list"
            items={[
              { label: 'Rows', value: summary.total_rows.toLocaleString() },
              ready
                ? { label: 'Ready to save', value: summary.valid_rows.toLocaleString() }
                : { label: 'Saved', value: summary.committed_rows.toLocaleString() },
              { label: 'With errors', value: summary.invalid_rows.toLocaleString() },
            ]}
          />
          <div className={styles.below}>
            <ListTable
              caption="Deliveries in this list"
              columns={COLUMNS}
              rows={batch.rows ?? []}
              getRowId={(row) => String(row.row_number)}
              perPage={25}
              empty={<Blank icon={TableProperties} title="No rows to show" />}
            />
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirming}
        title={`Save ${plural(summary.valid_rows, 'delivery', 'deliveries')}?`}
        confirmLabel="Save deliveries"
        onConfirm={() => {
          setConfirming(false)
          confirm.mutate(batch.id)
        }}
        onCancel={() => setConfirming(false)}
      >
        {summary.invalid_rows > 0
          ? `${plural(summary.invalid_rows, 'row has', 'rows have')} errors and will not be saved`
          : 'Every row in the file is ready'}
      </ConfirmDialog>
    </DetailPage>
  )
}
