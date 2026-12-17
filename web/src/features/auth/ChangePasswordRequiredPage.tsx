import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/Button/Button'
import { TextField } from '@/components/Field/TextField'
import { authApi } from '@/lib/api/authApi'
import { useAuth } from '@/lib/auth/AuthProvider'
import { ApiError } from '@/types/api'
import { AuthPage } from './AuthPage'
import styles from './Login.module.css'

/**
 * Shown when an administrator has issued a temporary password (FR-UAM-06).
 *
 * ProtectedRoute sends the user here and nowhere else while `must_change_password` is set,
 * and the API refuses every other route with PASSWORD_CHANGE_REQUIRED. Signing out is the
 * one other way off the page, for someone who does not have the temporary password yet. The
 * account still needs a new password, so the next sign-in comes back here.
 */
export function ChangePasswordRequiredPage() {
  const { user, logout } = useAuth()

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)

    if (next !== confirm) {
      setError('The new password and its confirmation do not match.')
      return
    }

    setSaving(true)
    try {
      await authApi.changePassword(current, next)
      // The server invalidates every token on change, so end the session here and
      // let them sign in with the password only they now know.
      await logout()
    } catch (err) {
      // Prefer the FIELD-level message. The envelope's top-level text for a 422 is
      // the generic "The request is invalid.", which tells the user nothing about
      // which rule they tripped — "not a breached password", say, or a mismatch.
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
    <AuthPage>
      <form className={styles.form} onSubmit={submit}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Choose a new password</h1>
          <p className={styles.subtitle}>
            {user?.name ? `${user.name}, an` : 'An'} administrator gave this account a temporary password. Choose one
            only you know.
          </p>
        </div>

        {error && (
          <p className={styles.alert} role="alert">
            {error}
          </p>
        )}

        <div className={styles.fields}>
          <TextField
            label="Temporary password"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            helper="At least 12 characters. A password known from a data breach is refused."
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
          <TextField
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>

        <Button type="submit" size="lg" fullWidth loading={saving}>
          Set password and sign in again
        </Button>

        <div className={styles.notes}>
          <p>
            <strong>Do not have the temporary password?</strong> Sign out and come back when you do. Your JIG-SPOTS
            administrator can give you another one.
          </p>
          <div>
            <Button type="button" variant="link" disabled={saving} onClick={() => void logout()}>
              Sign out
            </Button>
          </div>
        </div>
      </form>
    </AuthPage>
  )
}
