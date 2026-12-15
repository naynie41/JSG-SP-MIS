import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { AdminSettingsPage } from './AdminSettingsPage'
import { adminApi } from './api'
import { authApi } from '@/lib/api/authApi'
import type { AdminSettings } from './types'

vi.mock('./api', () => ({
  adminApi: { settings: vi.fn(), broadcast: vi.fn(), auditLogs: vi.fn() },
}))
vi.mock('@/lib/api/authApi', () => ({
  authApi: { changePassword: vi.fn() },
}))

const perms = { value: [] as string[] }
const logout = vi.fn()
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: 'system_administrator' }, name: 'Admin' },
    hasPermission: (p: string) => perms.value.includes(p),
    logout,
  }),
}))

const settings = adminApi.settings as Mock
const broadcast = adminApi.broadcast as Mock
const auditLogs = adminApi.auditLogs as Mock

const SETTINGS: AdminSettings = {
  general: [
    { label: 'Application name', value: 'JIG-SPOTS', source: 'APP_NAME' },
    { label: 'Environment', value: 'production', source: 'APP_ENV' },
    { label: 'Audit retention (days)', value: '—', source: 'config/audit.php' },
  ],
  security: {
    policy: [
      { label: 'MFA enforced', value: 'Enabled', source: 'MFA_ENFORCE' },
      { label: 'Lockout after (failed attempts)', value: '5', source: 'AUTH_LOCKOUT_MAX_ATTEMPTS' },
      { label: 'Absolute session lifetime (minutes)', value: '480', source: 'SESSION_ABSOLUTE_LIFETIME_MINUTES' },
    ],
    mfa_roles: [
      { key: 'system_administrator', name: 'System Administrator', requires_mfa: true },
      { key: 'mda_admin', name: 'MDA Admin', requires_mfa: false },
    ],
  },
  registry: {
    identity_fields: ['first_name', 'nin', 'bvn'],
    non_identity_fields: ['gender', 'lga'],
    locked: true,
    privacy: [{ label: 'Retention enforcement', value: 'Disabled', source: 'PRIVACY_RETENTION_ENABLED' }],
    consent_purposes: [{ key: 'cross_mda_sharing', label: 'Cross-MDA data sharing', gate: 'sharing' }],
  },
  notifications: [
    { key: 'in_app', available: true },
    { key: 'email', available: true },
    { key: 'sms', available: false },
  ],
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <AdminSettingsPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Admin console — Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms.value = ['dashboard.view']
    settings.mockResolvedValue(SETTINGS)
    auditLogs.mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } })
  })

  /* ------------------------------------------------- effective configuration */

  it('shows what is running, leaving out anything this deployment does not set', async () => {
    renderPage()

    expect(await screen.findByText('Application name')).toBeInTheDocument()
    expect(screen.getByText('JIG-SPOTS')).toBeInTheDocument()
    expect(screen.queryByText('Audit retention (days)')).not.toBeInTheDocument()
  })

  it('offers no control to change deployment configuration', async () => {
    renderPage()
    await screen.findByText('Application name')

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
  })

  it('puts the sign-in policy in plain words and names who needs two-factor', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Application name')

    await user.click(screen.getByRole('tab', { name: 'Sign-in policy' }))

    expect(screen.getByText('Two-factor sign-in').nextElementSibling).toHaveTextContent('On')
    expect(screen.getByText('Failed attempts before lockout').nextElementSibling).toHaveTextContent('5')
    expect(screen.getByText('Longest session').nextElementSibling).toHaveTextContent('8 hours')
    expect(screen.getByText('System Administrator').nextElementSibling).toHaveTextContent('Required')
    expect(screen.getByText('MDA Admin').nextElementSibling).toHaveTextContent('Not required')
  })

  it('reports the identity checks without offering to change them', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Application name')

    await user.click(screen.getByRole('tab', { name: 'Registry' }))

    expect(screen.getByText('First name, NIN, BVN')).toBeInTheDocument()
    expect(screen.getByText('Cross-MDA data sharing')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('reports which channels can deliver, including the ones that are not set up', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Application name')

    await user.click(screen.getByRole('tab', { name: 'Notifications' }))

    expect(screen.getByText('In the app').nextElementSibling).toHaveTextContent('On')
    expect(screen.getByText('SMS').nextElementSibling).toHaveTextContent('Not set up')
  })

  /* -------------------------------------------------------------- broadcast */

  it('sends a broadcast through the notification endpoint, then clears the form', async () => {
    broadcast.mockResolvedValue({ recipient_count: 12, message: 'Broadcast sent to 12 recipients.' })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Application name')

    await user.click(screen.getByRole('tab', { name: 'Notifications' }))
    await user.type(screen.getByLabelText('Subject'), 'Scheduled maintenance')
    await user.type(screen.getByLabelText('Message'), 'Saturday from 02:00.')
    await user.click(screen.getByRole('button', { name: 'Send to all users' }))

    await waitFor(() =>
      expect(broadcast).toHaveBeenCalledWith({ subject: 'Scheduled maintenance', body: 'Saturday from 02:00.' }),
    )
    await waitFor(() => expect(screen.getByLabelText('Subject')).toHaveValue(''))
  })

  it('will not send a broadcast without a subject', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Application name')

    await user.click(screen.getByRole('tab', { name: 'Notifications' }))
    await user.type(screen.getByLabelText('Message'), 'Saturday from 02:00.')

    expect(screen.getByRole('button', { name: 'Send to all users' })).toBeDisabled()
  })

  /* -------------------------------------------------------------- audit log */

  it('keeps the audit log reachable when the settings themselves cannot be read', async () => {
    settings.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText('Could not load settings')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Audit and security' }))

    expect(await screen.findByText('Nothing recorded yet')).toBeInTheDocument()
  })

  /* ----------------------------------------------------------- own password */

  it('lets the administrator change their own password', async () => {
    const changePassword = authApi.changePassword as Mock
    changePassword.mockResolvedValue({})
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Application name')

    await user.click(screen.getByRole('tab', { name: /your password/i }))
    const panel = screen.getByRole('tabpanel')
    await user.type(within(panel).getByLabelText('Current password'), 'OldPass123!x')
    await user.type(within(panel).getByLabelText('New password'), 'NewPass456!y')
    await user.type(within(panel).getByLabelText('Confirm new password'), 'NewPass456!y')
    await user.click(within(panel).getByRole('button', { name: 'Change password' }))

    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('OldPass123!x', 'NewPass456!y'))
    await waitFor(() => expect(logout).toHaveBeenCalled())
  })
})
