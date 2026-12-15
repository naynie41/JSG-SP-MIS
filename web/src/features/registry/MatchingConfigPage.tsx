import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { consoleStyles, LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { RadioGroup } from '@/components/Field/RadioGroup'
import { Icon } from '@/components/Icon/Icon'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { ApiError } from '@/types/api'
import { useAuth } from '@/lib/auth/AuthProvider'
import { COMPARATOR_OPTIONS, EXACT_BEHAVIOUR_OPTIONS, MATCH_FIELD_OPTIONS } from './constants'
import { useMatchingConfig, usePublishMatchingConfig } from './hooks'
import type { ExactMatchBehaviour, FuzzyFieldRule, MatchingConfig } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from './matching.module.css'

const fieldLabel = (value: string) => MATCH_FIELD_OPTIONS.find((option) => option.value === value)?.label ?? value

const percent = (share: number) => Math.round(share * 100)

export interface MatchingConfigPageProps {
  /** Rendered inside a host page that owns the heading (the administration console).
   *  Suppresses this page's own title so the document keeps a single h1. */
  embedded?: boolean
}

/**
 * How the duplicate check decides two records are the same person (FR-DUP-03). Publishing
 * never edits a version in place: it creates the next one, and is audited.
 */
export function MatchingConfigPage({ embedded = false }: MatchingConfigPageProps = {}) {
  const { hasPermission } = useAuth()
  const canView = hasPermission('matching.view')
  const { data: config, isLoading, refetch } = useMatchingConfig(canView)

  if (!canView) return <NoAccess>You do not have permission to view matching rules.</NoAccess>
  if (isLoading) return <Loading label="Loading matching rules" />
  if (!config) return <LoadError what="matching rules" onRetry={() => void refetch()} />

  return (
    <>
      {!embedded && <h1 className="sr-only">Matching rules</h1>}
      {/* Re-seed the editor whenever a new version becomes active. */}
      <ConfigEditor key={config.id} config={config} canEdit={hasPermission('matching.edit')} />
    </>
  )
}

function ConfigEditor({ config, canEdit }: { config: MatchingConfig; canEdit: boolean }) {
  const publish = usePublishMatchingConfig()
  const [rules, setRules] = useState<string[][]>(config.deterministic_rules)
  const [fuzzy, setFuzzy] = useState<FuzzyFieldRule[]>(config.fuzzy_fields)
  const [review, setReview] = useState(config.review_threshold)
  const [autoAccept, setAutoAccept] = useState<number | null>(config.auto_accept_threshold)
  const [behaviour, setBehaviour] = useState<ExactMatchBehaviour>(config.exact_match_behaviour)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const total = percent(fuzzy.reduce((sum, rule) => sum + rule.weight, 0))
  const draft = {
    deterministic_rules: rules,
    fuzzy_fields: fuzzy,
    review_threshold: review,
    auto_accept_threshold: autoAccept,
    exact_match_behaviour: behaviour,
  }
  const changed = JSON.stringify(draft) !== JSON.stringify(pick(config))

  const setRule = (index: number, change: Partial<FuzzyFieldRule>) =>
    setFuzzy(fuzzy.map((rule, i) => (i === index ? { ...rule, ...change } : rule)))

  function validate(): string | null {
    if (fuzzy.length === 0) return 'Add at least one field to compare.'
    if (fuzzy.some((rule) => !(rule.weight > 0))) return 'Give every field a weight above 0%, or remove it.'
    if (new Set(fuzzy.map((rule) => rule.field)).size < fuzzy.length) return 'Compare each field only once.'
    if (rules.some((rule) => rule.length === 0)) return 'Remove empty rules, or add a field to them.'
    if (autoAccept !== null && autoAccept < review) return 'Auto-accept must start at or above the review limit.'
    return null
  }

  function openConfirm() {
    const message = validate()
    setError(message)
    if (!message) setConfirmOpen(true)
  }

  async function doPublish() {
    try {
      await publish.mutateAsync({ ...draft, description: note.trim() || null })
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not publish the rules.')
    }
    setConfirmOpen(false)
  }

  return (
    <>
      {error && (
        <p className={`${layout.alert} ${styles.alert}`} role="alert">
          {error}
        </p>
      )}

      <div className={styles.grid}>
        <Panel
          title="Compare these fields"
          aside={
            <span className={total === 100 ? undefined : styles.off} role="status">
              Total {total}%
            </span>
          }
        >
          <div className={styles.scroll} tabIndex={0} role="region" aria-label="Fields to compare">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Field</th>
                  <th scope="col">Compare by</th>
                  <th scope="col">Weight</th>
                  {canEdit && (
                    <th scope="col">
                      <span className="sr-only">Remove</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {fuzzy.map((rule, index) => {
                  const name = fieldLabel(rule.field)
                  return (
                    <tr key={index}>
                      <td>
                        <select
                          className={consoleStyles.control}
                          aria-label={`Field ${index + 1}`}
                          value={rule.field}
                          disabled={!canEdit}
                          onChange={(event) => setRule(index, { field: event.target.value })}
                        >
                          {MATCH_FIELD_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className={consoleStyles.control}
                          aria-label={`Compare ${name} by`}
                          value={rule.comparator}
                          disabled={!canEdit}
                          onChange={(event) =>
                            setRule(index, { comparator: event.target.value as FuzzyFieldRule['comparator'] })
                          }
                        >
                          {COMPARATOR_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <span className={styles.weight}>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            aria-label={`Weight for ${name}`}
                            value={percent(rule.weight)}
                            disabled={!canEdit}
                            onChange={(event) => setRule(index, { weight: Number(event.target.value) / 100 })}
                          />
                          <output>{percent(rule.weight)}%</output>
                        </span>
                      </td>
                      {canEdit && (
                        <td>
                          <RemoveButton
                            label={`Remove ${name}`}
                            onClick={() => setFuzzy(fuzzy.filter((_, i) => i !== index))}
                          />
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {canEdit && fuzzy.length < MATCH_FIELD_OPTIONS.length && (
            <Button
              variant="tertiary"
              leftIcon={Plus}
              onClick={() => {
                const unused = MATCH_FIELD_OPTIONS.find((option) => !fuzzy.some((rule) => rule.field === option.value))
                if (unused) setFuzzy([...fuzzy, { field: unused.value, comparator: 'exact', weight: 0.05 }])
              }}
            >
              Add field
            </Button>
          )}
        </Panel>

        <div className={styles.stack}>
          <Panel title="Always the same person">
            <ExactRules rules={rules} canEdit={canEdit} onChange={setRules} />
            <RadioGroup
              label="When this happens"
              name="exact-behaviour"
              options={EXACT_BEHAVIOUR_OPTIONS}
              value={behaviour}
              onChange={(value) => setBehaviour(value as ExactMatchBehaviour)}
              disabled={!canEdit}
            />
          </Panel>

          <Panel title="Score limits">
            <div className={styles.score} aria-hidden="true">
              <span style={{ flex: percent(review) }}>New person</span>
              <span style={{ flex: Math.max(0, percent(autoAccept ?? 1) - percent(review)) }}>Review</span>
              {autoAccept !== null && <span style={{ flex: 100 - percent(autoAccept) }}>Auto</span>}
            </div>
            <label className={styles.limit}>
              Review from
              <input
                type="range"
                min={0}
                max={100}
                value={percent(review)}
                disabled={!canEdit}
                onChange={(event) => setReview(Number(event.target.value) / 100)}
              />
              <output>{percent(review)}%</output>
            </label>
            {autoAccept !== null && (
              <label className={styles.limit}>
                Auto-accept from
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={percent(autoAccept)}
                  disabled={!canEdit}
                  onChange={(event) => setAutoAccept(Number(event.target.value) / 100)}
                />
                <output>{percent(autoAccept)}%</output>
              </label>
            )}
            {canEdit && (
              <button
                type="button"
                className={consoleStyles.textButton}
                onClick={() => setAutoAccept(autoAccept === null ? Math.max(review, 0.95) : null)}
              >
                {autoAccept === null ? 'Turn on auto-accept' : 'Turn off auto-accept'}
              </button>
            )}
          </Panel>
        </div>
      </div>

      {canEdit && (
        <div className={styles.publish}>
          <input
            type="text"
            className={consoleStyles.control}
            aria-label="Note for this version"
            placeholder="What changed?"
            maxLength={255}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button onClick={openConfirm} loading={publish.isPending} disabled={!changed || total !== 100}>
            Publish version {config.version + 1}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`Publish version ${config.version + 1}?`}
        confirmLabel="Publish"
        loading={publish.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={doPublish}
      >
        New imports are checked with these rules from now on. Version {config.version} stays in the history.
      </ConfirmDialog>
    </>
  )
}

/** The parts of a version that can be edited, in the order the draft lists them. */
function pick(config: MatchingConfig) {
  return {
    deterministic_rules: config.deterministic_rules,
    fuzzy_fields: config.fuzzy_fields,
    review_threshold: config.review_threshold,
    auto_accept_threshold: config.auto_accept_threshold,
    exact_match_behaviour: config.exact_match_behaviour,
  }
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.remove} aria-label={label} onClick={onClick}>
      <Icon icon={X} size={16} />
    </button>
  )
}

/** Sets of fields that settle it on their own: all of a rule's fields must be the same. */
function ExactRules({
  rules,
  canEdit,
  onChange,
}: {
  rules: string[][]
  canEdit: boolean
  onChange: (rules: string[][]) => void
}) {
  if (!canEdit) {
    return (
      <ol className={styles.rules}>
        {rules.map((rule, index) => (
          <li key={index}>Same {rule.map(fieldLabel).join(' and ')}</li>
        ))}
      </ol>
    )
  }

  return (
    <>
      <ol className={styles.rules}>
        {rules.map((rule, index) => (
          <li key={index}>
            <span className={styles.fields}>
              Same
              {rule.map((field) => (
                <button
                  key={field}
                  type="button"
                  className={styles.field}
                  aria-label={`Remove ${fieldLabel(field)} from rule ${index + 1}`}
                  onClick={() => onChange(rules.map((r, i) => (i === index ? r.filter((f) => f !== field) : r)))}
                >
                  {fieldLabel(field)}
                  <Icon icon={X} size={14} />
                </button>
              ))}
              <select
                className={styles.add}
                aria-label={`Add a field to rule ${index + 1}`}
                value=""
                onChange={(event) =>
                  onChange(rules.map((r, i) => (i === index ? [...r, event.target.value] : r)))
                }
              >
                <option value="">and…</option>
                {MATCH_FIELD_OPTIONS.filter((option) => !rule.includes(option.value)).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </span>
            <RemoveButton
              label={`Remove rule ${index + 1}`}
              onClick={() => onChange(rules.filter((_, i) => i !== index))}
            />
          </li>
        ))}
      </ol>
      <Button variant="tertiary" leftIcon={Plus} onClick={() => onChange([...rules, ['nin']])}>
        Add rule
      </Button>
    </>
  )
}
