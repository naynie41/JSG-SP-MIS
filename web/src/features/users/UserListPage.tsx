import { useState } from 'react'
import { Ban, CheckCircle2, KeyRound, LockOpen, PauseCircle, Pencil, Plus, ShieldOff, Users } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Blank, ListTable, LoadError, Muted, NoAccess, PageActions, TwoLine, Who } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import type { MenuAction } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { Modal } from '@/components/Modal/Modal'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime } from '@/lib/utils/datetime'
import { groupBy } from '@/lib/utils/groupBy'
import { sentence } from '@/lib/utils/text'
import { UserFormModal } from './UserFormModal'
import { useForcePasswordReset, useResetMfa, useUnlockUser, useUserStatus, useUsers } from './hooks'
import type { ManagedUser } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from './users.module.css'

interface ConfirmState {
  title: string
  body: React.ReactNode
  confirmLabel: string
  danger: boolean
  run: () => Promise<unknown>
}

export interface UserListPageProps {
  /** Rendered inside a host page that owns the heading (the administration console).
   *  Suppresses this page's own title so the document keeps a single h1. */
  embedded?: boolean
  /** Open on an empty create form. */
  startNew?: boolean
}

const STATUSES = ['active', 'suspended', 'deactivated'].map((value) => ({ value, label: sentence(value) }))

export function UserListPage({ embedded = false, startNew = false }: UserListPageProps = {}) {
  const { hasPermission } = useAuth()
  const canView = hasPermission('user.view')
  const canCreate = hasPermission('user.create')
  const canEdit = hasPermission('user.edit')

  const { data: users = [], isLoading, error, refetch } = useUsers(canView)
  const statusMutation = useUserStatus()
  const passwordReset = useForcePasswordReset()
  const resetMfa = useResetMfa()
  const unlockMutation = useUnlockUser()

  const [formState, setFormState] = useState<{ open: boolean; user: ManagedUser | null }>({
    open: startNew && canCreate,
    user: null,
  })
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  // A temporary password is returned exactly once by the API; it lives here only
  // until the administrator dismisses the dialog.
  const [issued, setIssued] = useState<{ name: string; password: string } | null>(null)
  const busy = statusMutation.isPending || passwordReset.isPending || resetMfa.isPending || unlockMutation.isPending

  if (!canView) return <NoAccess>You do not have permission to view users.</NoAccess>

  function buildActions(user: ManagedUser): MenuAction[] {
    const actions: MenuAction[] = [
      { label: 'Edit', icon: Pencil, onSelect: () => setFormState({ open: true, user }) },
    ]

    // Offered FIRST when it applies, and only then. A lockout is the one state the
    // list already flagged but gave nobody a way to clear — an admin looking at a
    // locked row is almost certainly here to fix exactly that.
    //
    // Deliberately separate from Activate: a locked account is usually still `active`,
    // so reactivating it would appear to do nothing while the real block remained.
    if (user.is_locked) {
      actions.push({
        label: 'Unlock account',
        icon: LockOpen,
        onSelect: () =>
          setConfirm({
            title: 'Unlock this account?',
            confirmLabel: 'Unlock',
            danger: false,
            body: (
              <>
                <strong>{user.name}</strong> was locked after repeated failed sign-ins. Unlocking clears the lock and
                the attempt count so they can sign in again straight away. Their password is unchanged — if they have
                forgotten it, force a password reset instead.
              </>
            ),
            run: () => unlockMutation.mutateAsync(user.id),
          }),
      })
    }

    if (user.status !== 'active') {
      actions.push({
        label: 'Activate',
        icon: CheckCircle2,
        onSelect: () => statusMutation.mutate({ id: user.id, action: 'activate' }),
      })
    }
    if (user.status === 'active') {
      actions.push({
        label: 'Suspend',
        icon: PauseCircle,
        danger: true,
        onSelect: () =>
          setConfirm({
            title: 'Suspend user?',
            confirmLabel: 'Suspend',
            danger: true,
            body: (
              <>
                <strong>{user.name}</strong> will be signed out and unable to sign in until reactivated.
              </>
            ),
            run: () => statusMutation.mutateAsync({ id: user.id, action: 'suspend' }),
          }),
      })
    }
    if (user.status !== 'deactivated') {
      actions.push({
        label: 'Deactivate',
        icon: Ban,
        danger: true,
        onSelect: () =>
          setConfirm({
            title: 'Deactivate user?',
            confirmLabel: 'Deactivate',
            danger: true,
            body: (
              <>
                <strong>{user.name}</strong> will be signed out and deactivated. This can be reversed.
              </>
            ),
            run: () => statusMutation.mutateAsync({ id: user.id, action: 'deactivate' }),
          }),
      })
    }

    actions.push({
      label: 'Force password reset',
      icon: KeyRound,
      onSelect: () =>
        setConfirm({
          title: 'Force password reset?',
          confirmLabel: 'Reset password',
          danger: false,
          body: (
            <>
              <strong>{user.name}</strong> will be signed out and given a temporary
              password, which you must pass to them directly. They choose their own on
              the next sign-in.
            </>
          ),
          run: async () => {
            const result = await passwordReset.mutateAsync(user.id)
            // Shown once and never retrievable again — hold it until dismissed.
            setIssued({ name: user.name, password: result.temporary_password })
          },
        }),
    })

    if (user.mfa_enabled) {
      actions.push({
        label: 'Reset MFA',
        icon: ShieldOff,
        onSelect: () =>
          setConfirm({
            title: 'Reset MFA?',
            confirmLabel: 'Reset MFA',
            danger: false,
            body: (
              <>
                Clears MFA for <strong>{user.name}</strong>. If their role requires MFA they will
                re-enrol at next sign-in.
              </>
            ),
            run: () => resetMfa.mutateAsync(user.id),
          }),
      })
    }

    return actions
  }

  const columns: Column<ManagedUser>[] = [
    { key: 'name', header: 'Name', render: (u) => <Who name={u.name} sub={u.email} /> },
    {
      key: 'role',
      header: 'Role',
      render: (u) => <TwoLine main={u.role?.name ?? 'No role'} sub={u.mda?.name} />,
    },
    { key: 'seen', header: 'Last sign-in', render: (u) => (u.last_login_at ? formatDateTime(u.last_login_at) : <Muted>Never</Muted>) },
    {
      key: 'mfa',
      header: 'Two-factor',
      // Off while the role requires it is the gap an administrator needs to see.
      render: (u) =>
        u.mfa_enabled ? (
          <Badge variant="success">On</Badge>
        ) : u.mfa_required ? (
          <Badge variant="warning">Required</Badge>
        ) : (
          <Badge variant="neutral">Off</Badge>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      // Lockout is a runtime state on top of the stored status (FR-UAM-06): an account
      // can be `active` yet temporarily locked after failed sign-in attempts.
      render: (u) => (
        <>
          <Badge variant={statusVariant(u.status)}>{sentence(u.status)}</Badge>
          {u.is_locked && (
            <>
              {' '}
              <Badge variant="danger">Locked</Badge>
            </>
          )}
        </>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (u) => (canEdit ? <Menu label={`Actions for ${u.name}`} actions={buildActions(u)} /> : null),
    },
  ]

  const roles = [...groupBy(users, (u) => u.role?.key ?? '')]
    .filter(([key]) => key !== '')
    .map(([key, people]) => ({ value: key, label: people[0].role?.name ?? key }))

  const newUser = canCreate && (
    <Button leftIcon={Plus} onClick={() => setFormState({ open: true, user: null })}>
      New user
    </Button>
  )

  return (
    <>
      {!embedded && <h1 className="sr-only">Users</h1>}
      <PageActions>{newUser}</PageActions>

      {error ? (
        <LoadError what="users" onRetry={() => void refetch()} />
      ) : (
        <ListTable
          caption="Users"
          columns={columns}
          rows={users}
          getRowId={(u) => u.id}
          loading={isLoading}
          search={{ label: 'Search name or email', text: (u) => `${u.name} ${u.email}` }}
          filters={[
            { label: 'All roles', options: roles, test: (u, role) => u.role?.key === role },
            {
              label: 'All statuses',
              options: [...STATUSES, { value: 'locked', label: 'Locked' }],
              test: (u, status) => (status === 'locked' ? u.is_locked === true : u.status === status),
            },
            {
              label: 'Any two-factor',
              options: [
                { value: 'on', label: 'Two-factor on' },
                { value: 'off', label: 'Two-factor off' },
              ],
              test: (u, state) => u.mfa_enabled === (state === 'on'),
            },
          ]}
          empty={<Blank icon={Users} title="No users yet" action={newUser} />}
        />
      )}

      <UserFormModal
        open={formState.open}
        user={formState.user}
        onClose={() => setFormState({ open: false, user: null })}
      />

      <ConfirmDialog
        open={confirm !== null}
        danger={confirm?.danger}
        title={confirm?.title ?? ''}
        confirmLabel={confirm?.confirmLabel}
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (!confirm) return
          await confirm.run()
          setConfirm(null)
        }}
      >
        {confirm?.body}
      </ConfirmDialog>

      {/*
        The temporary password is returned by the API exactly once and is not stored
        in readable form anywhere, so this dialog is the only chance to copy it.
        Closing it without copying means running the reset again.
      */}
      <Modal
        open={issued !== null}
        onClose={() => setIssued(null)}
        title="Temporary password"
        footer={<Button onClick={() => setIssued(null)}>Done</Button>}
      >
        <p>
          Give this to <strong>{issued?.name}</strong> directly. They must change it
          when they next sign in, and can do nothing else until they do.
        </p>
        <p className={layout.alert} role="status">
          It is shown only now. If you close this without copying it, run the reset
          again.
        </p>
        <code className={styles.secret}>{issued?.password}</code>
        <Button
          variant="secondary"
          onClick={() => {
            if (issued) void navigator.clipboard?.writeText(issued.password)
          }}
        >
          Copy to clipboard
        </Button>
      </Modal>
    </>
  )
}
