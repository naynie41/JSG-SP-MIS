import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, Page, Panel } from '@/components/Console'
import { TextField } from '@/components/Field/TextField'
import { TextareaField } from '@/components/Field/TextareaField'
import { ChangePasswordPanel } from '@/features/mda/MdaSettingsPage'
import { sentence } from '@/lib/utils/text'
import { AdminAuditPanel } from './AdminAuditPanel'
import { useAdminSettings, useBroadcast } from './hooks'
import type { AdminSettings, SettingRow } from './types'
import styles from './console.module.css'

/** Plain wording for the values the server reports, by the key that sets each one. */
const LABELS: Record<string, string> = {
  APP_LOCALE: 'Language',
  APP_DEBUG: 'Debug mode',
  MFA_ENFORCE: 'Two-factor sign-in',
  MFA_ISSUER: 'Name in the authenticator app',
  MFA_RECOVERY_CODE_COUNT: 'Recovery codes per person',
  AUTH_LOCKOUT_MAX_ATTEMPTS: 'Failed attempts before lockout',
  AUTH_LOCKOUT_MAX_MINUTES: 'Longest lockout',
  SESSION_IDLE_TIMEOUT_MINUTES: 'Sign out when idle for',
  SESSION_ABSOLUTE_LIFETIME_MINUTES: 'Longest session',
  RATE_LIMIT_EXPORTS_PER_MINUTE: 'Exports allowed per minute',
  PRIVACY_PROCESSING_REQUIRES_CONSENT: 'Consent needed to process records',
  PRIVACY_RETENTION_ENABLED: 'Retention rules',
  PRIVACY_RETENTION_DELETE_HARD: 'Delete records when retention ends',
}

const ACRONYMS = /\b(nin|bvn|lga|mda)\b/gi

const CHANNELS: Record<string, string> = { in_app: 'In the app', email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp' }

/** '480' → '8 hours'. */
function minutes(value: string): string {
  const total = Number(value)
  if (!Number.isFinite(total) || total <= 0) return value
  const [amount, unit] = total % 60 === 0 ? [total / 60, 'hour'] : [total, 'minute']
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`
}

function show({ value, source }: SettingRow): string {
  if (source.endsWith('_MINUTES')) return minutes(value)
  if (value === 'Enabled') return 'On'
  if (value === 'Disabled') return 'Off'
  return value
}

function Pairs({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className={styles.pairs}>
      {items.flatMap(([label, value]) => [<dt key={label}>{label}</dt>, <dd key={`${label} value`}>{value}</dd>])}
    </dl>
  )
}

/** The server sends a dash for a value this deployment does not set; there is nothing to show. */
const rows = (list: SettingRow[]) =>
  list
    .filter((row) => row.value !== '—')
    .map((row): [string, string] => [LABELS[row.source] ?? row.label, show(row)])

const fieldNames = (keys: string[]) =>
  sentence(keys.join(', ')).replace(ACRONYMS, (word) => word.toUpperCase())

function NotificationsPanel({ channels }: { channels: AdminSettings['notifications'] }) {
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const broadcast = useBroadcast()

  function send(event: FormEvent) {
    event.preventDefault()
    broadcast.mutate(
      { subject: subject.trim(), body: body.trim() },
      {
        onSuccess: () => {
          setSubject('')
          setBody('')
        },
      },
    )
  }

  return (
    <div className={styles.stack}>
      <Panel title="Message every user">
        <form className={styles.form} onSubmit={send}>
          <TextField label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
          <TextareaField label="Message" rows={4} value={body} onChange={(event) => setBody(event.target.value)} />
          <Button type="submit" loading={broadcast.isPending} disabled={!subject.trim() || !body.trim()}>
            Send to all users
          </Button>
        </form>
      </Panel>
      <Panel title="Channels">
        <Pairs
          items={channels.map(({ key, available }) => [CHANNELS[key] ?? sentence(key), available ? 'On' : 'Not set up'])}
        />
      </Panel>
    </div>
  )
}

/**
 * Platform settings, opened from the account menu.
 *
 * The configuration shown is read only: it is what this deployment is running with, and
 * is changed where it is set. The exceptions are a broadcast, which goes out through the
 * existing notifier, and the administrator's own password. Role permissions live under
 * Users & access.
 */
export function AdminSettingsPage() {
  const { data, isLoading, refetch } = useAdminSettings()

  // Only the configuration tabs wait for it; the audit log and password work without it.
  const withSettings = (content: (settings: AdminSettings) => ReactNode) => {
    if (data) return content(data)
    return isLoading ? <Loading label="Loading settings" /> : <LoadError what="settings" onRetry={() => void refetch()} />
  }

  return (
    <Page
      label="Settings"
      layout="side"
      tabs={[
        {
          id: 'general',
          label: 'General',
          content: withSettings((s) => (
            <Panel title="General">
              <Pairs items={rows(s.general)} />
            </Panel>
          )),
        },
        {
          id: 'security',
          label: 'Sign-in policy',
          content: withSettings((s) => (
            <div className={styles.stack}>
              <Panel title="Sign-in policy">
                <Pairs items={rows(s.security.policy)} />
              </Panel>
              <Panel title="Two-factor by role">
                <Pairs
                  items={s.security.mfa_roles.map((role) => [role.name, role.requires_mfa ? 'Required' : 'Not required'])}
                />
              </Panel>
            </div>
          )),
        },
        {
          id: 'registry',
          label: 'Registry',
          content: withSettings((s) => (
            <div className={styles.stack}>
              <Panel title="Checked on every record">
                <p>{fieldNames(s.registry.identity_fields)}</p>
              </Panel>
              <Panel title="Privacy">
                <Pairs
                  items={[
                    ...rows(s.registry.privacy),
                    ['Consent is asked for', s.registry.consent_purposes.map((purpose) => purpose.label).join(', ') || 'Nothing'],
                  ]}
                />
              </Panel>
            </div>
          )),
        },
        {
          id: 'notifications',
          label: 'Notifications',
          content: withSettings((s) => <NotificationsPanel channels={s.notifications} />),
        },
        { id: 'audit', label: 'Audit and security', content: <AdminAuditPanel /> },
        { id: 'password', label: 'Your password', content: <ChangePasswordPanel /> },
      ]}
    />
  )
}
