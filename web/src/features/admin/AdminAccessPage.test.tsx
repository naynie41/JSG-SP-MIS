import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { AdminAccessPage } from './AdminAccessPage'
import { adminApi } from './api'
import { userApi, roleApi } from '@/features/users/api'
import { accessApi } from '@/features/access/api'
import type { LoginActivity } from './types'
import type { PermissionMatrix } from '@/features/access/types'

// The console must COMPOSE the Phase 1 modules — so we mock the Phase 1 API layer and
// assert the section drives it, rather than mocking the console's own endpoints.
vi.mock('@/features/users/api', () => ({
  userApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), changeStatus: vi.fn(), forcePasswordReset: vi.fn(), resetMfa: vi.fn() },
  roleApi: { list: vi.fn() },
}))
vi.mock('@/features/access/api', () => ({
  accessApi: { roles: vi.fn(), matrix: vi.fn(), updateRolePermissions: vi.fn() },
}))
vi.mock('./api', () => ({ adminApi: { summary: vi.fn(), loginActivity: vi.fn() } }))

const perms = { value: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: 'system_administrator' }, name: 'Admin' },
    hasPermission: (p: string) => perms.value.includes(p),
  }),
}))

const listUsers = userApi.list as Mock
const listRoles = roleApi.list as Mock
const accessRoles = accessApi.roles as Mock
const accessMatrix = accessApi.matrix as Mock
const updateRolePermissions = accessApi.updateRolePermissions as Mock
const loginActivity = adminApi.loginActivity as Mock

const managedUsers = [
  {
    id: 'u1', name: 'Ada Officer', email: 'ada@example.test', status: 'active',
    is_locked: true, locked_until: new Date(Date.now() + 6e5).toISOString(),
    mfa_enabled: false, mfa_required: true, last_login_at: null,
    mda: { id: 'm1', name: 'MDA A', type: 'ministry' }, role: { key: 'mda_admin', name: 'MDA Admin' }, permissions: [],
  },
  {
    id: 'u2', name: 'Bola Admin', email: 'bola@example.test', status: 'suspended',
    is_locked: false, locked_until: null, mfa_enabled: true, mfa_required: true, last_login_at: null,
    mda: null, role: { key: 'system_administrator', name: 'System Administrator' }, permissions: [],
  },
]

const activity: LoginActivity = {
  window_days: 30,
  summary: { logins: 42, failed_logins: 3, lockouts: 1, mfa_resets: 2 },
  daily: [
    { date: '2026-12-14', logins: 30 },
    { date: '2026-12-15', logins: 12 },
  ],
  entries: [
    { id: 'e1', action: 'auth.login', outcome: 'success', actor: 'Ada Officer', actor_email: 'ada@example.test', actor_mda: 'MDA A', ip_address: '10.0.0.1', at: new Date().toISOString() },
    { id: 'e2', action: 'auth.login_failed', outcome: 'failure', actor: 'Ada Officer', actor_email: 'ada@example.test', actor_mda: 'MDA A', ip_address: '10.0.0.2', at: new Date().toISOString() },
    { id: 'e3', action: 'auth.account_locked', outcome: 'security', actor: 'Ada Officer', actor_email: null, actor_mda: null, ip_address: '10.0.0.3', at: new Date().toISOString() },
  ],
}

const MATRIX: PermissionMatrix = {
  permissions: [
    { key: 'beneficiary.view', module: 'beneficiary', action: 'view', action_label: 'View', description: 'View beneficiaries', role_grantable: true, sensitive: false },
    { key: 'beneficiary.export', module: 'beneficiary', action: 'export', action_label: 'Export', description: 'Export beneficiaries', role_grantable: true, sensitive: true },
    { key: 'export.reveal_pii', module: 'export', action: 'reveal_pii', action_label: 'Reveal PII', description: 'Unmask NIN/BVN', role_grantable: false, sensitive: true },
  ],
  roles: [
    { id: 'r-mda', key: 'mda_admin', name: 'MDA Admin', editable: true, permissions: ['beneficiary.view'] },
    { id: 'r-admin', key: 'system_administrator', name: 'System Administrator', editable: false, permissions: ['beneficiary.view', 'beneficiary.export', 'export.reveal_pii'] },
  ],
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <AdminAccessPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Admin console: Users & access (composes Phase 1)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms.value = ['user.view', 'user.create', 'user.edit', 'role.view', 'role.edit', 'permission.view']
    listUsers.mockResolvedValue(managedUsers)
    listRoles.mockResolvedValue([{ id: 'r1', key: 'mda_admin', name: 'MDA Admin', requires_mfa: true }])
    accessRoles.mockResolvedValue([{ id: 'r1', key: 'mda_admin', name: 'MDA Admin', description: null, requires_mfa: true, permissions: ['user.view'] }])
    accessMatrix.mockResolvedValue(MATRIX)
    loginActivity.mockResolvedValue(activity)
  })

  /* ------------------------------------------------------------- composition */

  it('drives the EXISTING Phase 1 user endpoint — no parallel user store', async () => {
    renderPage()

    expect(await screen.findByText('Ada Officer')).toBeInTheDocument()
    // The section fetched users through the Phase 1 api layer, not a console endpoint.
    expect(listUsers).toHaveBeenCalled()
    expect(adminApi.summary).not.toHaveBeenCalled()
  })

  it('exposes the full Phase 1 user administration surface', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Ada Officer')

    // Create comes straight from the existing page.
    expect(screen.getByRole('button', { name: 'New user' })).toBeInTheDocument()

    // The per-user administrative actions live in that page's row menu.
    await user.click(screen.getByRole('button', { name: /actions for Ada Officer/i }))
    expect(await screen.findByText('Suspend')).toBeInTheDocument()
    expect(screen.getByText('Deactivate')).toBeInTheDocument()
    expect(screen.getByText('Force password reset')).toBeInTheDocument()
    // Ada has not enrolled MFA, so there is nothing to reset for her.
    expect(screen.queryByText('Reset MFA')).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    // Bola HAS MFA enrolled — the reset action is offered there.
    await user.click(screen.getByRole('button', { name: /actions for Bola Admin/i }))
    expect(await screen.findByText('Reset MFA')).toBeInTheDocument()
  })

  it('surfaces account status including runtime lockout, and MFA compliance', async () => {
    renderPage()
    await screen.findByText('Ada Officer')

    // Ada is `active` but currently LOCKED — both states are shown.
    const ada = screen.getByRole('row', { name: /Ada Officer/ })
    expect(within(ada).getByText('Active')).toBeInTheDocument()
    expect(within(ada).getByText('Locked')).toBeInTheDocument()
    // Two-factor: Ada's role requires it but the account has not enrolled, a gap.
    expect(within(ada).getByText('Required')).toBeInTheDocument()

    const bola = screen.getByRole('row', { name: /Bola Admin/ })
    expect(within(bola).getByText('Suspended')).toBeInTheDocument()
    expect(within(bola).getByText('On')).toBeInTheDocument()
  })

  it('finds a user by name or email, and filters by account state', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Ada Officer')

    await user.type(screen.getByLabelText('Search name or email'), 'bola@')
    expect(screen.queryByText('Ada Officer')).not.toBeInTheDocument()
    expect(screen.getByText('Bola Admin')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('All statuses'), 'locked')
    expect(screen.getByText('No matches')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Ada Officer')).toBeInTheDocument()
  })

  /* ------------------------------------------------------------------- roles */

  async function openRoles() {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Roles' }))
    await screen.findByRole('checkbox', { name: 'View' })
    return user
  }

  it('edits a role and saves through the RBAC endpoint', async () => {
    updateRolePermissions.mockResolvedValue({ role: { ...MATRIX.roles[0]!, permissions: ['beneficiary.view', 'beneficiary.export'] } })
    const user = await openRoles()

    expect(screen.getByRole('checkbox', { name: 'View' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Export' })).not.toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'Export' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(updateRolePermissions).toHaveBeenCalledWith('r-mda', ['beneficiary.view', 'beneficiary.export']),
    )
  })

  it('saves only a real change, and can discard it', async () => {
    const user = await openRoles()
    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: 'Export' }))
    expect(save).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(save).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Export' })).not.toBeChecked()
  })

  it('never offers export.reveal_pii as a role grant', async () => {
    await openRoles()

    expect(screen.getByRole('checkbox', { name: 'Reveal PII' })).toBeDisabled()
    expect(screen.getByText('Never given to a role')).toBeInTheDocument()
  })

  it('locks the System Administrator role', async () => {
    const user = await openRoles()
    await user.click(screen.getByRole('button', { name: /System Administrator/ }))

    expect(await screen.findByText('All permissions, locked')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'View' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
  })

  it('flags a sensitive grant as needing DPO sign-off', async () => {
    const user = await openRoles()
    expect(screen.queryByText('DPO sign-off')).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Export' }))
    expect(screen.getByText('DPO sign-off')).toBeInTheDocument()
  })

  it('shows roles read only without the role edit permission', async () => {
    perms.value = ['user.view', 'role.view', 'permission.view']
    await openRoles()

    expect(screen.getByRole('checkbox', { name: 'Export' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
  })

  /* ---------------------------------------------------------------- sign-ins */

  it('shows sign-ins projected from the audit log', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Ada Officer')

    await user.click(screen.getByRole('tab', { name: 'Sign-ins' }))

    const table = await screen.findByRole('table', { name: 'Sign-in history' })
    expect(within(table).getByText('Sign-in failed')).toBeInTheDocument()
    expect(within(table).getByText('Account locked')).toBeInTheDocument()
    expect(within(table).getByText('10.0.0.1')).toBeInTheDocument()
    // Outcomes are badged so failures and security events read at a glance.
    expect(within(table).getByText('Failed')).toBeInTheDocument()
    expect(within(table).getByText('Security')).toBeInTheDocument()

    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Sign-ins by day' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Two-factor by role' })).toBeInTheDocument()
  })

  /* -------------------------------------------------------- permission gating */

  it('inherits Phase 1 permission gating — a view-only admin gets no write actions', async () => {
    perms.value = ['user.view', 'role.view'] // no user.create / user.edit
    renderPage()
    await screen.findByText('Ada Officer')

    expect(screen.queryByRole('button', { name: 'New user' })).not.toBeInTheDocument()
    // With no edit permission the row action menu is not offered at all.
    expect(screen.queryByRole('button', { name: /actions for/i })).not.toBeInTheDocument()
  })

  it('blocks the users view entirely without user.view', async () => {
    perms.value = []
    renderPage()

    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(listUsers).not.toHaveBeenCalled()
  })

  it('keeps the roles closed without permission.view, and never fetches them', async () => {
    perms.value = ['user.view']
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Roles' }))

    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(accessMatrix).not.toHaveBeenCalled()
  })
})
