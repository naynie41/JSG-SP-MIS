import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MdaSettingsPage } from './MdaSettingsPage'
import { authApi } from '@/lib/api/authApi'
import { notificationApi } from '@/features/notifications/api'
import { ApiError } from '@/types/api'

/* Every capability is mocked at its SOURCE — settings owns no endpoint of its own. */
vi.mock('@/lib/api/authApi', () => ({
  authApi: {
    login: vi.fn(), me: vi.fn(), logout: vi.fn(),
    mfaChallenge: vi.fn(), mfaEnroll: vi.fn(), mfaVerify: vi.fn(),
    changePassword: vi.fn(), mfaDisable: vi.fn(),
  },
}))
vi.mock('@/features/notifications/api', () => ({
  notificationApi: {
    list: vi.fn(), unreadCount: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn(),
    preferences: vi.fn(), updatePreferences: vi.fn(),
  },
}))

const account = {
  name: 'Amina Bello',
  email: 'amina@health.jg.gov.ng',
  status: 'active',
  mfa_enabled: false,
  mfa_required: false,
  last_login_at: '2026-08-07T08:15:00+01:00',
  role: { key: 'mda_admin', name: 'MDA Admin' },
  mda: { id: 'm1', name: 'Ministry of Health', type: 'ministry' },
}
const logout = vi.fn()
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({ user: account, logout, hasPermission: () => true }),
}))

const changePassword = authApi.changePassword as Mock
const mfaDisable = authApi.mfaDisable as Mock
const preferences = notificationApi.preferences as Mock
const updatePreferences = notificationApi.updatePreferences as Mock

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <MdaSettingsPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

async function openTab(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('tab', { name }))
  return screen.getByRole('tabpanel')
}

describe('MDA console — Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    account.mfa_enabled = false
    account.mfa_required = false
    account.mda = { id: 'm1', name: 'Ministry of Health', type: 'ministry' }
    preferences.mockResolvedValue({ email_enabled: true })
    updatePreferences.mockResolvedValue({ email_enabled: false })
    changePassword.mockResolvedValue({ message: 'Password updated. Please sign in again.' })
    mfaDisable.mockResolvedValue({ message: 'ok' })
  })

  /**
   * A development partner implements in this same workspace, so the screens must not call it
   * an MDA. Only the words differ: role key, permissions and scoping are the same.
   */
  it('names a partner organisation as what it is', async () => {
    const gov = renderPage()
    expect(within(await screen.findByRole('tabpanel')).getByText('MDA')).toBeInTheDocument()
    gov.unmount()

    account.mda = { id: 'm9', name: 'Save the Children', type: 'partner' }
    renderPage()
    const panel = await screen.findByRole('tabpanel')
    expect(within(panel).getByText('Organisation')).toBeInTheDocument()
    expect(within(panel).getByText('Partner Admin')).toBeInTheDocument()
    expect(within(panel).queryByText(/MDA/)).not.toBeInTheDocument()
  })

  it('offers the three settings areas', async () => {
    renderPage()
    for (const name of ['Your account', 'Notifications', 'Password']) {
      expect(await screen.findByRole('tab', { name })).toBeInTheDocument()
    }
  })

  /* ------------------------------------------------------------------ profile */

  it('shows the signed-in account from /auth/me', async () => {
    renderPage()
    const panel = await screen.findByRole('tabpanel')

    expect(within(panel).getByText('Amina Bello')).toBeInTheDocument()
    expect(within(panel).getByText('amina@health.jg.gov.ng')).toBeInTheDocument()
    expect(within(panel).getByText('MDA Admin')).toBeInTheDocument()
    expect(within(panel).getByText('Ministry of Health')).toBeInTheDocument()
  })

  it('does not offer a profile edit form — there is no self-service endpoint', async () => {
    renderPage()
    const panel = await screen.findByRole('tabpanel')

    // Absent, not disabled: PATCH /users/{user} is an administrator capability, so an
    // editable form here would fail for most users of this console.
    expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(panel).getByText('To change these, ask the System Administrator')).toBeInTheDocument()
  })

  /* -------------------------------------------------------------- preferences */

  it('reads and writes the existing notification preference', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('tabpanel')

    const panel = await openTab(user, 'Notifications')
    await waitFor(() => expect(preferences).toHaveBeenCalled())

    const toggle = await within(panel).findByRole('switch', { name: 'Also send my notifications by email' })
    expect(toggle).toBeChecked()

    await user.click(toggle)
    await waitFor(() => expect(updatePreferences).toHaveBeenCalledWith(false))
  })

  /* ----------------------------------------------------------------- security */

  it('changes the password through the existing endpoint and ends the session', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('tabpanel')

    const panel = await openTab(user, 'Password')
    await user.type(within(panel).getByLabelText('Current password'), 'OldPass123!x')
    await user.type(within(panel).getByLabelText('New password'), 'NewPass456!y')
    await user.type(within(panel).getByLabelText('Confirm new password'), 'NewPass456!y')
    await user.click(within(panel).getByRole('button', { name: 'Change password' }))

    await waitFor(() => expect(changePassword).toHaveBeenCalledWith('OldPass123!x', 'NewPass456!y'))
    // The server invalidates the session, so staying signed in would 401 on the next call.
    await waitFor(() => expect(logout).toHaveBeenCalled())
  })

  it('catches a mismatched confirmation before calling the server', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('tabpanel')

    const panel = await openTab(user, 'Password')
    await user.type(within(panel).getByLabelText('Current password'), 'OldPass123!x')
    await user.type(within(panel).getByLabelText('New password'), 'NewPass456!y')
    await user.type(within(panel).getByLabelText('Confirm new password'), 'Different1!z')
    await user.click(within(panel).getByRole('button', { name: 'Change password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/do not match/i)
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('surfaces the server’s rejection rather than inventing its own', async () => {
    changePassword.mockRejectedValue(new ApiError(422, 'VALIDATION', 'The current password is incorrect.'))
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('tabpanel')

    const panel = await openTab(user, 'Password')
    await user.type(within(panel).getByLabelText('Current password'), 'wrong')
    await user.type(within(panel).getByLabelText('New password'), 'NewPass456!y')
    await user.type(within(panel).getByLabelText('Confirm new password'), 'NewPass456!y')
    await user.click(within(panel).getByRole('button', { name: 'Change password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/current password is incorrect/i)
    expect(logout).not.toHaveBeenCalled()
  })

  /**
   * MFA left this screen on 2026-09-22: it is mandatory for the System Administrator
   * alone and managed in the administration console. No role that can reach this page
   * is able to enrol, so a panel here could only report "Not enabled" beside an
   * explanation of why nothing could be done about it.
   *
   * Asserted as an absence so it cannot drift back in, and so that anyone restoring it
   * has to decide deliberately rather than by copying an older file.
   */
  it('offers no two-factor controls at all', async () => {
    account.mfa_enabled = true
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('tabpanel')

    const panel = await openTab(user, 'Password')

    expect(within(panel).queryByText(/two-factor/i)).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /turn off two-factor/i })).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText('Authentication code')).not.toBeInTheDocument()
    expect(mfaDisable).not.toHaveBeenCalled()

    // The panel is still there and still does its actual job.
    expect(within(panel).getByRole('button', { name: /change password/i })).toBeInTheDocument()
  })

})
