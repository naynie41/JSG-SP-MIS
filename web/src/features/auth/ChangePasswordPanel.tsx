import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/Button/Button'
import { Panel } from '@/components/Console'
import { TextField } from '@/components/Field/TextField'
import { useToast } from '@/components/Toast/ToastProvider'
import { authApi } from '@/lib/api/authApi'
import { useAuth } from '@/lib/auth/AuthProvider'
import { ApiError } from '@/types/api'
import styles from '@/features/console/console.module.css'

/** The signed-in person's own password. The server ends every session when it changes. */
export function ChangePasswordPanel() {
  const { logout } = useAuth()
  const toast = useToast()

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (next !== confirm) {
      setError('The new passwords do not match.')
      return
    }
    setSaving(true)
    try {
      await authApi.changePassword(current, next)
      toast.success('Password updated', 'Please sign in again with your new password.')
      // The session is already dead on the server; end it here before the next request fails.
      await logout()
    } catch (err) {
      // The top-level message of a 422 is generic; the rule that was broken is on the field.
      if (err instanceof ApiError) {
        const fields = Object.values(err.fieldErrors())
        setError(fields.length > 0 ? fields.join(' ') : err.message)
      } else {
        setError('Could not change your password.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel title="Password">
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
      <form className={styles.form} onSubmit={submit}>
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
          helper="At least 12 characters, with upper and lower case, a number and a symbol"
        />
        <TextField
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
        <Button type="submit" loading={saving} disabled={!current || !next || !confirm}>
          Change password
        </Button>
        <p className={styles.note}>You will be signed out and asked to sign in again</p>
      </form>
    </Panel>
  )
}
