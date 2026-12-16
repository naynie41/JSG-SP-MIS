import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import type { ButtonVariant } from '@/components/Button/Button'
import { TextareaField } from '@/components/Field/TextareaField'
import { Modal } from '@/components/Modal/Modal'
import { ApiError } from '@/types/api'
import layout from '@/features/shared/formLayout.module.css'

export interface RecordAction<K extends string> {
  key: K
  label: string
  icon: LucideIcon
  variant: ButtonVariant
  /** Words asked for before it is saved. Without this the button acts at once. */
  ask?: { title: string; label: string; required?: boolean }
}

/** What can be done to a record now, and the words some of it needs. */
export function RecordActions<K extends string>({
  actions,
  onRun,
}: {
  actions: RecordAction<K>[]
  onRun: (key: K, words: string) => Promise<unknown>
}) {
  const [asking, setAsking] = useState<RecordAction<K> | null>(null)
  const [running, setRunning] = useState<K | null>(null)
  const [words, setWords] = useState('')
  const [error, setError] = useState<string | null>(null)

  function choose(action: RecordAction<K>) {
    setError(null)
    setWords('')
    if (action.ask) setAsking(action)
    else void run(action)
  }

  async function run(action: RecordAction<K>) {
    if (action.ask?.required && words.trim() === '') return setError('Write something first')
    setError(null)
    setRunning(action.key)
    try {
      await onRun(action.key, words.trim())
      setAsking(null)
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not save this. Please try again')
    } finally {
      setRunning(null)
    }
  }

  const alert = error && (
    <p className={layout.alert} role="alert">
      {error}
    </p>
  )

  return (
    <>
      {!asking && alert}
      {actions.map((action) => (
        <Button
          key={action.key}
          variant={action.variant}
          leftIcon={action.icon}
          loading={running === action.key && !asking}
          disabled={running !== null}
          onClick={() => choose(action)}
        >
          {action.label}
        </Button>
      ))}

      {asking?.ask && (
        <Modal
          open
          onClose={() => setAsking(null)}
          title={asking.ask.title}
          footer={
            <>
              <Button variant="tertiary" onClick={() => setAsking(null)} disabled={running !== null}>
                Cancel
              </Button>
              <Button
                variant={asking.variant === 'danger' ? 'danger' : 'primary'}
                onClick={() => void run(asking)}
                loading={running !== null}
              >
                {asking.label}
              </Button>
            </>
          }
        >
          <div className={layout.form}>
            {alert}
            <TextareaField
              label={asking.ask.label}
              required={asking.ask.required}
              rows={3}
              value={words}
              onChange={(event) => setWords(event.target.value)}
            />
          </div>
        </Modal>
      )}
    </>
  )
}
