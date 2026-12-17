import { LogIn } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { Blank, ListTable, LoadError, Loading, Muted, Page, Stats, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { GrantsPanel } from '@/features/access/GrantsPanel'
import { UserListPage } from '@/features/users/UserListPage'
import { useUsers } from '@/features/users/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime, formatDay } from '@/lib/utils/datetime'
import { groupBy } from '@/lib/utils/groupBy'
import { AdminRolesPanel } from './AdminRolesPanel'
import { auditAction } from './auditActions'
import { ChartPanel, COLOR, Columns, Stacked } from '@/features/console/charts'
import { useLoginActivity } from './hooks'
import type { LoginActivity, LoginActivityEntry } from './types'
import { useStartNew } from '@/features/console/useStartNew'
import styles from '@/features/console/console.module.css'

const OUTCOME = {
  success: { label: 'Success', variant: 'success' },
  failure: { label: 'Failed', variant: 'danger' },
  security: { label: 'Security', variant: 'warning' },
} as const

const SIGN_IN_COLUMNS: Column<LoginActivityEntry>[] = [
  { key: 'at', header: 'When', render: (entry) => formatDateTime(entry.at) },
  { key: 'actor', header: 'Account', render: (entry) => <TwoLine main={entry.actor} sub={entry.actor_mda} /> },
  { key: 'action', header: 'Event', render: (entry) => auditAction(entry.action) },
  {
    key: 'outcome',
    header: 'Result',
    render: (entry) => <Badge variant={OUTCOME[entry.outcome].variant}>{OUTCOME[entry.outcome].label}</Badge>,
  },
  { key: 'ip', header: 'IP address', render: (entry) => entry.ip_address ?? <Muted>Not recorded</Muted> },
]

/** Sign-ins by day. */
function DailyPanel({ daily }: { daily: LoginActivity['daily'] }) {
  return (
    <ChartPanel
      title="Sign-ins by day"
      note={`Last ${daily.length} days`}
      table={{ columns: ['Day', 'Sign-ins'], rows: daily.map((day) => [formatDay(day.date), String(day.logins)]) }}
    >
      <Columns
        unit="sign-ins"
        height={150}
        points={daily.map((day) => ({
          key: day.date,
          label: String(Number(day.date.slice(8))),
          title: formatDay(day.date),
          value: day.logins,
        }))}
      />
    </ChartPanel>
  )
}

function TwoFactorPanel() {
  const { hasPermission } = useAuth()
  const { data: users } = useUsers(hasPermission('user.view'))
  if (!users) return null

  const roles = groupBy(users, (user) => user.role?.name ?? 'No role')
  const rows = [...roles]
    .map(([label, people]) => {
      const on = people.filter((person) => person.mfa_enabled).length
      return { label, parts: [on, people.length - on] }
    })
    .sort((a, b) => b.parts[0] + b.parts[1] - a.parts[0] - a.parts[1])

  return (
    <ChartPanel
      title="Two-factor by role"
      table={{
        columns: ['Role', 'On', 'Off'],
        rows: rows.map((row) => [row.label, ...row.parts.map(String)]),
      }}
    >
      <Stacked
        rows={rows}
        series={[
          { label: 'On', color: COLOR.main },
          { label: 'Off', color: COLOR.attention },
        ]}
      />
    </ChartPanel>
  )
}

/**
 * Sign-in history, read from the audit log rather than a log of its own. It carries who,
 * what, where and when; recorded values never reach the browser.
 */
function SignInsPanel() {
  const { data, isLoading, refetch } = useLoginActivity()

  if (isLoading) return <Loading label="Loading sign-ins" />
  if (!data) return <LoadError what="sign-ins" onRetry={() => void refetch()} />

  const { summary } = data

  return (
    <>
      <Stats
        label="Sign-ins"
        items={[
          { label: 'Signed in', value: summary.logins.toLocaleString(), note: `Last ${data.window_days} days` },
          { label: 'Failed', value: summary.failed_logins.toLocaleString() },
          { label: 'Locked out', value: summary.lockouts.toLocaleString() },
          { label: 'Two-factor resets', value: summary.mfa_resets.toLocaleString() },
        ]}
      />
      <div className={`${styles.grid} ${styles.above}`}>
        <DailyPanel daily={data.daily} />
        <TwoFactorPanel />
      </div>
      <ListTable
        caption="Sign-in history"
        columns={SIGN_IN_COLUMNS}
        rows={data.entries}
        getRowId={(entry) => entry.id}
        empty={<Blank icon={LogIn} title="No sign-ins yet" />}
      />
    </>
  )
}

/** Users, what each role may do, who may read another MDA, and who has been signing in. */
export function AdminAccessPage() {
  const startNew = useStartNew()

  return (
    <Page
      label="Users and access"
      tabs={[
        { id: 'users', label: 'Users', content: <UserListPage embedded startNew={startNew} /> },
        { id: 'roles', label: 'Roles', content: <AdminRolesPanel /> },
        { id: 'grants', label: 'Access to other MDAs', content: <GrantsPanel /> },
        { id: 'signins', label: 'Sign-ins', content: <SignInsPanel /> },
      ]}
    />
  )
}
