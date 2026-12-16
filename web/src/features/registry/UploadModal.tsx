import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { FileField } from '@/components/Field/FileField'
import { SelectField } from '@/components/Field/SelectField'
import { Modal } from '@/components/Modal/Modal'
import { useAllActivities, useProgrammeCatalog } from '@/features/programmes/hooks'
import { ApiError } from '@/types/api'
import { IMPORT_SOURCE_OPTIONS } from './constants'
import { useUploadImport } from './hooks'
import layout from '@/features/shared/formLayout.module.css'

/**
 * Upload a beneficiary file. The programme is required and the activity is optional
 * (Decisions §9); nobody is registered until the rows have been reviewed.
 */
export function UploadModal({ activityId: startWith = '', onClose }: { activityId?: string; onClose: () => void }) {
  const navigate = useNavigate()
  const catalog = useProgrammeCatalog()
  const activities = useAllActivities()
  const upload = useUploadImport()

  const [chosenProgramme, setChosenProgramme] = useState<string | null>(null)
  const [activityId, setActivityId] = useState(startWith)
  const [source, setSource] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)

  const all = activities.data?.items ?? []
  // An activity runs exactly one programme, so one chosen beforehand settles it.
  const programmeId = chosenProgramme ?? all.find((a) => a.id === startWith)?.programme_id ?? ''
  const programmes = (catalog.data?.items ?? []).map((p) => ({ value: p.id, label: p.name }))
  const options = all
    .filter((a) => a.involves_beneficiaries && a.status !== 'archived' && a.programme_id === programmeId)
    .map((a) => ({ value: a.id, label: a.name }))
  const nothingToChoose = catalog.isSuccess && programmes.length === 0

  async function submit() {
    if (!programmeId) return setError('Choose a programme')
    if (!file) return setError('Choose a file')
    setError(null)
    try {
      const batch = await upload.mutateAsync({
        file,
        programmeId,
        activityId: activityId || undefined,
        source: source || undefined,
      })
      navigate(`/imports/${batch.id}`)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Upload failed. Please try again')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Upload beneficiaries"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={upload.isPending} disabled={nothingToChoose}>
            Upload and check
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
        {catalog.isError && (
          <p className={layout.alert} role="alert">
            The programme list could not be loaded. Close this and try again
          </p>
        )}
        {nothingToChoose && (
          <p className={layout.alert} role="status">
            You have no programme yet. Ask the System Administrator to assign one
          </p>
        )}
        <SelectField
          label="Programme"
          required
          placeholder="Choose a programme"
          options={programmes}
          value={programmeId}
          onChange={(event) => {
            setChosenProgramme(event.target.value)
            setActivityId('')
          }}
        />
        <SelectField
          label="Activity (optional)"
          placeholder="None"
          options={options}
          disabled={options.length === 0}
          value={activityId}
          onChange={(event) => setActivityId(event.target.value)}
        />
        <SelectField
          label="Where the data came from"
          options={IMPORT_SOURCE_OPTIONS}
          value={source}
          onChange={(event) => setSource(event.target.value)}
        />
        <FileField
          label="File"
          accept=".csv,.xlsx,.xls"
          helper="Excel or CSV, up to 10 MB. You review every row before anyone is registered"
          onFilesSelected={(files) => setFile(files[0] ?? null)}
        />
      </div>
    </Modal>
  )
}
