import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import type { BadgeVariant } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, Panel } from '@/components/Console'
import { SelectField } from '@/components/Field/SelectField'
import { TextField } from '@/components/Field/TextField'
import { formatDay } from '@/lib/utils/datetime'
import { ApiError } from '@/types/api'
import { useConfirmMapping, useImportMapping } from './hooks'
import { FIELD_LABELS } from './importFields'
import type { ImportMappingProposal, MappingConfidence } from './types'
import styles from './mapping.module.css'
import consoleStyles from '@/features/console/console.module.css'

/** "Not present in this file" — distinct from "not yet answered". */
const ABSENT = '__absent__'

const CONFIDENCE: Record<MappingConfidence, { label: string; variant: BadgeVariant }> = {
  high: { label: 'Likely', variant: 'success' },
  low: { label: 'Uncertain', variant: 'warning' },
  none: { label: 'No suggestion', variant: 'neutral' },
}

/** Where a filled-in match came from, so a reviewer knows whose choices they are checking. */
function filledFrom(source: NonNullable<ImportMappingProposal['prefilled_from']>) {
  let who = ''
  if (source.type === 'previous_import') {
    if (source.confirmed_by) who += ` by ${source.confirmed_by}`
    if (source.confirmed_at) who += ` on ${formatDay(source.confirmed_at)}`
  }
  return `Filled in from ${source.name}${who && `, matched${who}`}. Check the first group before you continue`
}

/**
 * Match the file's columns to ours, between upload and checking (Decisions §11).
 *
 * A wrong NIN, BVN, name or phone column does not fail: it merges two people. So those are
 * never filled in from a guess, only suggested, and real values from the file sit beside
 * each one because a header alone does not say what is in it. The server refuses an
 * unfinished match whatever this screen does.
 */
export function ImportMappingPanel({ batchId }: { batchId: string }) {
  const { data: proposal, isLoading, refetch } = useImportMapping(batchId)
  const confirm = useConfirmMapping(batchId)

  // `undefined` = untouched (fall back to the server's map/suggestion);
  // ABSENT = explicitly "not present"; a string = a chosen header.
  const [answers, setAnswers] = useState<Record<string, string | undefined>>({})
  const [templateName, setTemplateName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const identityFields = proposal?.identity_fields ?? []

  /** The value shown in a field's selector: the officer's answer, else what the server pre-filled. */
  function valueFor(field: string, p: ImportMappingProposal): string {
    const answered = answers[field]
    if (answered !== undefined) return answered

    const prefilled = p.column_map[field]
    if (field in p.column_map) return prefilled ?? ABSENT

    // A suggestion is NOT an answer — it is shown, never pre-selected for identity
    // fields, or the guard would be satisfied by a machine guess.
    return identityFields.includes(field) ? '' : (p.suggestions[field]?.header ?? '')
  }

  if (isLoading) return <Loading label="Reading the columns" />
  if (!proposal) return <LoadError what="the columns" onRetry={() => void refetch()} />

  const unanswered = identityFields.filter((field) => valueFor(field, proposal) === '')
  // A SOCU file must say which SOCU record each row is; "not in this file" is no answer here.
  if (proposal.requires_source_record_id && !answers.original_record_id) unanswered.push('original_record_id')

  const headerOptions = [
    { value: '', label: 'Choose a column' },
    ...proposal.detected_headers.filter((h) => h.trim() !== '').map((h) => ({ value: h, label: h })),
    { value: ABSENT, label: 'Not in this file' },
  ]

  async function submit() {
    if (!proposal) return
    setError(null)

    const columnMap: Record<string, string | null> = {}
    for (const field of Object.keys(proposal.suggestions)) {
      const value = valueFor(field, proposal)
      // Unanswered NON-identity fields are simply omitted; identity fields cannot be
      // unanswered by this point because the button is disabled until they are.
      if (value === '') continue
      columnMap[field] = value === ABSENT ? null : value
    }

    try {
      await confirm.mutateAsync({ columnMap, saveTemplateAs: templateName.trim() || undefined })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the columns. Please try again')
    }
  }

  const fields = Object.keys(proposal.suggestions)
  const identity = fields.filter((f) => identityFields.includes(f))
  const others = fields.filter((f) => !identityFields.includes(f))

  function renderField(field: string) {
    const suggestion = proposal!.suggestions[field] ?? { header: null, confidence: 'none' as const, reason: '' }
    const value = valueFor(field, proposal!)
    const isIdentity = identityFields.includes(field)

    /*
     * Values from the chosen column, or from the SUGGESTED one while nothing is chosen.
     * The samples are what make the decision possible, so they have to be visible
     * BEFORE the officer picks — showing them only after selection would mean deciding
     * blind and then being shown the evidence.
     */
    const shownHeader = value && value !== ABSENT ? value : suggestion.header
    const samples = shownHeader ? (proposal!.samples[shownHeader] ?? []) : []

    return (
      <div key={field} className={styles.row}>
        <SelectField
          label={FIELD_LABELS[field] ?? field}
          required={isIdentity}
          options={headerOptions}
          value={value}
          onChange={(event) => setAnswers((current) => ({ ...current, [field]: event.target.value }))}
        />
        <div className={styles.facts}>
          <div className={styles.badges}>
            {isIdentity && <Badge variant={value === '' ? 'danger' : 'success'}>{value === '' ? 'Choose one' : 'Chosen'}</Badge>}
            {suggestion.header && value === '' && (
              <Badge variant={CONFIDENCE[suggestion.confidence].variant}>
                {CONFIDENCE[suggestion.confidence].label}: {suggestion.header}
              </Badge>
            )}
          </div>
          {samples.length > 0 && <span className={consoleStyles.note}>{samples.slice(0, 3).join(', ')}</span>}
        </div>
      </div>
    )
  }

  return (
    <div className={consoleStyles.stack}>
      {proposal.prefilled_from && <p className={consoleStyles.warn}>{filledFrom(proposal.prefilled_from)}</p>}
      {proposal.unknown_headers.length > 0 && (
        <p className={consoleStyles.warn} role="status">
          Not in this file: {proposal.unknown_headers.join(', ')}. Choose those again
        </p>
      )}
      {error && (
        <p className={consoleStyles.alert} role="alert">
          {error}
        </p>
      )}

      <Panel title="Who each person is">{identity.map(renderField)}</Panel>
      <Panel title="Other details">{others.map(renderField)}</Panel>

      {proposal.normalized_preview.length > 0 && (
        <Panel title="First row, as it will be read">
          <div className={styles.scroll}>
            <table className={styles.preview}>
              <caption className="sr-only">The first row in your file and how it will be compared</caption>
              <thead>
                <tr>
                  <th scope="col">Detail</th>
                  <th scope="col">Your column</th>
                  <th scope="col">In your file</th>
                  <th scope="col">Read as</th>
                </tr>
              </thead>
              <tbody>
                {proposal.normalized_preview.map((row) => (
                  <tr key={row.field}>
                    <th scope="row">{FIELD_LABELS[row.field] ?? row.field}</th>
                    <td>{row.header}</td>
                    <td>{row.original}</td>
                    <td>{row.normalized ?? <Badge variant="danger">Cannot be used</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel title="Continue">
        <div className={consoleStyles.form}>
          <TextField
            label="Save these choices as (optional)"
            placeholder="Health monthly returns"
            value={templateName}
            onChange={(event) => setTemplateName(event.target.value)}
            helper="Fills them in next time a file has the same columns"
          />
          <Button
            rightIcon={ArrowRight}
            onClick={() => void submit()}
            loading={confirm.isPending}
            disabled={unanswered.length > 0}
          >
            Check the file
          </Button>
          {unanswered.length > 0 && (
            <p className={consoleStyles.note}>
              Choose {unanswered.map((field) => FIELD_LABELS[field] ?? field).join(', ')} to continue
            </p>
          )}
        </div>
      </Panel>
    </div>
  )
}
