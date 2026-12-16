import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/Button/Button'
import { SelectField } from '@/components/Field/SelectField'
import { TextareaField } from '@/components/Field/TextareaField'
import { TextField } from '@/components/Field/TextField'
import { Modal } from '@/components/Modal/Modal'
import { useActivities, useProgrammeCatalog } from '@/features/programmes/hooks'
import { PersonField } from '@/features/registry/PersonField'
import type { Beneficiary } from '@/features/registry/types'
import { nairaToKobo } from '@/lib/utils/money'
import { ApiError } from '@/types/api'
import { BENEFIT_TYPE_OPTIONS, VERIFICATION_METHOD_OPTIONS } from './constants'
import { useRecordBenefit, useVerifyBenefit } from './hooks'
import type { Benefit, VerificationMethod } from './types'
import layout from '@/features/shared/formLayout.module.css'

const METHODS = VERIFICATION_METHOD_OPTIONS.filter((option) => !option.disabled)

/** Today by the reader's own clock, as the date field wants it. */
function today(): string {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

const referenceLabel = (method: string) => (method === 'signature' ? 'Signature reference' : 'Note (optional)')

/**
 * Record what one person received. It is a record only: no money moves (Decisions §5).
 * Whether this organisation may deliver to the person is the server's decision, and its
 * refusal is shown as it comes back.
 */
function useDeliveryForm(person: Beneficiary | undefined, onSaved: (benefit: Benefit) => void) {
  const [beneficiary, setBeneficiary] = useState<Beneficiary | null>(person ?? null)
  const [programmeId, setProgrammeId] = useState('')
  const [values, setValues] = useState({
    activity_id: '',
    benefit_type: 'cash',
    delivery_date: today(),
    quantity: '',
    unit: '',
    value: '',
    funding_source: '',
    method: 'none',
    reference: '',
    notes: '',
  })
  const [error, setError] = useState<string | null>(null)

  const programmes = useProgrammeCatalog()
  const activities = useActivities(programmeId || undefined)
  const record = useRecordBenefit()

  const field = (key: keyof typeof values) => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) => setValues({ ...values, [key]: event.target.value }),
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!beneficiary) return setError('Choose the person')
    if (!programmeId) return setError('Choose the programme')
    if (values.delivery_date === '') return setError('Enter the date it was delivered')
    if (values.method === 'signature' && values.reference.trim() === '') return setError('Enter the signature reference')
    setError(null)
    try {
      onSaved(
        await record.mutateAsync({
          beneficiary_id: beneficiary.id,
          programme_id: programmeId,
          activity_id: values.activity_id || undefined,
          benefit_type: values.benefit_type,
          quantity: values.quantity ? Number(values.quantity) : undefined,
          unit: values.unit || undefined,
          monetary_value: nairaToKobo(values.value),
          funding_source: values.funding_source || undefined,
          delivery_date: values.delivery_date,
          verification_method: values.method as VerificationMethod,
          verification_reference: values.reference || undefined,
          notes: values.notes || undefined,
        }),
      )
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not save the delivery. Please try again')
    }
  }

  const activityOptions = (activities.data?.items ?? []).map((a) => ({ value: a.id, label: a.name }))

  const form = (
    <form id="delivery-form" onSubmit={(event) => void submit(event)} noValidate className={layout.form}>
      {error && (
        <p className={layout.alert} role="alert">
          {error}
        </p>
      )}
      <PersonField label="Person" required value={beneficiary} onChange={setBeneficiary} />
      <SelectField
        label="Programme"
        required
        placeholder="Choose a programme"
        options={(programmes.data?.items ?? []).map((p) => ({ value: p.id, label: p.name }))}
        value={programmeId}
        onChange={(event) => {
          setProgrammeId(event.target.value)
          setValues({ ...values, activity_id: '' })
        }}
        helper="The person must be enrolled in it"
        error={programmes.isError ? 'The list could not be loaded. Please try again' : undefined}
      />
      <SelectField
        label="Activity (optional)"
        placeholder="None"
        options={activityOptions}
        disabled={activityOptions.length === 0}
        {...field('activity_id')}
      />
      <div className={layout.grid2}>
        <SelectField label="Benefit" required options={BENEFIT_TYPE_OPTIONS} {...field('benefit_type')} />
        <TextField label="Date delivered" type="date" required max={today()} {...field('delivery_date')} />
      </div>
      <div className={layout.grid2}>
        <TextField label="Quantity" type="number" min={0} {...field('quantity')} />
        <TextField label="Unit" placeholder="Bags, kits, sessions" {...field('unit')} />
      </div>
      <div className={layout.grid2}>
        <TextField label="Value (₦)" type="number" min={0} step="0.01" {...field('value')} />
        <TextField label="Funded by" {...field('funding_source')} />
      </div>
      <SelectField label="How it was confirmed" options={METHODS} {...field('method')} />
      {values.method !== 'none' && (
        <TextField
          label={referenceLabel(values.method)}
          required={values.method === 'signature'}
          {...field('reference')}
        />
      )}
      <TextareaField label="Notes (optional)" rows={2} {...field('notes')} />
    </form>
  )

  return { form, saving: record.isPending }
}

const Save = ({ saving }: { saving: boolean }) => (
  <Button type="submit" form="delivery-form" loading={saving}>
    Save delivery
  </Button>
)

/** The form on its own page. Cleared by remounting it after each save. */
export function DeliveryForm({ onSaved }: { onSaved: (benefit: Benefit) => void }) {
  const { form, saving } = useDeliveryForm(undefined, onSaved)
  return (
    <>
      {form}
      <Save saving={saving} />
    </>
  )
}

export function RecordDeliveryModal({ person, onClose }: { person?: Beneficiary; onClose: () => void }) {
  const { form, saving } = useDeliveryForm(person, onClose)
  return (
    <Modal
      open
      onClose={onClose}
      title="Record delivery"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Save saving={saving} />
        </>
      }
    >
      {form}
    </Modal>
  )
}

/** Confirm, after the fact, that a delivery happened (FR-BEN-04). */
export function VerifyDeliveryModal({ benefit, onClose }: { benefit: Benefit; onClose: () => void }) {
  const verify = useVerifyBenefit()
  const [method, setMethod] = useState('field_confirmation')
  const [reference, setReference] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    if (method === 'signature' && reference.trim() === '') return setError('Enter the signature reference')
    setError(null)
    try {
      await verify.mutateAsync({
        id: benefit.id,
        input: { verification_method: method, verification_reference: reference.trim() || undefined },
      })
      onClose()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not verify the delivery. Please try again')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Verify the delivery${benefit.beneficiary_name ? ` to ${benefit.beneficiary_name}` : ''}`}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose} disabled={verify.isPending}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={verify.isPending}>
            Verify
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
          label="How it was confirmed"
          required
          options={METHODS.filter((option) => option.value !== 'none')}
          value={method}
          onChange={(event) => setMethod(event.target.value)}
        />
        <TextField
          label={referenceLabel(method)}
          required={method === 'signature'}
          value={reference}
          onChange={(event) => setReference(event.target.value)}
        />
      </div>
    </Modal>
  )
}
