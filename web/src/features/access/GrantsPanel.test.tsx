import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { GrantsPanel } from './GrantsPanel'
import { accessApi } from './api'
import type { AccessGrant } from './types'

vi.mock('./api', () => ({
  accessApi: { grants: vi.fn(), createGrant: vi.fn(), revokeGrant: vi.fn() },
}))

// The grant form pulls users + MDAs for its pickers.
vi.mock('@/features/users/hooks', () => ({
  useUsers: () => ({ data: [{ id: 'u-1', name: 'Amina Bello', email: 'amina@x.test' }] }),
}))
vi.mock('@/features/mdas/hooks', () => ({
  useMdas: () => ({ data: [{ id: 'm-2', name: 'MDA B' }] }),
}))

let perms = new Set<string>(['mda-access.view', 'mda-access.create', 'mda-access.edit'])
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({ hasPermission: (p: string) => perms.has(p) }),
}))

const grantsFn = accessApi.grants as Mock
const createFn = accessApi.createGrant as Mock
const revokeFn = accessApi.revokeGrant as Mock

const grants: AccessGrant[] = [
  {
    id: 'g-1',
    user: { id: 'u-1', name: 'Amina Bello', email: 'amina@x.test' },
    mda: { id: 'm-2', name: 'MDA B' },
    granted_by: 'Admin',
    granted_at: new Date().toISOString(),
    reason: 'Joint programme',
    expires_at: null,
    active: true,
    revoked_at: null,
    revoked_by: null,
    revocation_reason: null,
    created_at: new Date().toISOString(),
  },
]

function renderPage(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  )
}

describe('GrantsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms = new Set(['mda-access.view', 'mda-access.create', 'mda-access.edit'])
  })

  it('lists grants and creates a new one', async () => {
    grantsFn.mockResolvedValue(grants)
    createFn.mockResolvedValue({ ...grants[0], id: 'g-2' })
    const user = userEvent.setup()

    renderPage(<GrantsPanel />)

    // Existing grant is shown with user + MDA + active status.
    expect(await screen.findByText('Amina Bello')).toBeInTheDocument()
    expect(screen.getByText('MDA B')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()

    // Open the grant modal and submit (scope to the dialog — the header button
    // shares the "Grant access" label).
    await user.click(screen.getByRole('button', { name: 'Grant access' }))
    const dialog = screen.getByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('User'), 'u-1')
    await user.selectOptions(within(dialog).getByLabelText('MDA they can read'), 'm-2')
    await user.click(within(dialog).getByRole('button', { name: /^grant access$/i }))

    await waitFor(() =>
      expect(createFn).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u-1', mda_id: 'm-2' })),
    )
  })

  it('revokes a grant after confirmation', async () => {
    grantsFn.mockResolvedValue(grants)
    revokeFn.mockResolvedValue({ message: 'ok' })
    const user = userEvent.setup()

    renderPage(<GrantsPanel />)

    await screen.findByText('Amina Bello')
    await user.click(screen.getByRole('button', { name: 'Revoke' }))
    // Confirm dialog → confirm (scope to the dialog; the row button also says "Revoke").
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^revoke$/i }))

    await waitFor(() => expect(revokeFn).toHaveBeenCalledWith('g-1'))
  })

  it('shows a revoked grant as revoked, not as expired', async () => {
    grantsFn.mockResolvedValue([
      {
        ...grants[0]!,
        active: false,
        revoked_at: new Date().toISOString(),
        revoked_by: 'Admin',
        revocation_reason: 'Review concluded',
      },
    ])
    renderPage(<GrantsPanel />)

    // Revoking retains the row (NFR-PRV-01), so "not active" no longer means "expired".
    // Reporting a withdrawal as a lapse would misstate how the access actually ended.
    expect(await screen.findByText('Revoked')).toBeInTheDocument()
    expect(screen.queryByText('Expired')).not.toBeInTheDocument()
    expect(screen.getByText(/^by Admin on/)).toBeInTheDocument()
    expect(screen.getByText(/Review concluded/)).toBeInTheDocument()
  })

  it('still shows an expired grant as expired', async () => {
    grantsFn.mockResolvedValue([
      { ...grants[0]!, active: false, expires_at: '2020-01-01T00:00:00Z' },
    ])
    renderPage(<GrantsPanel />)

    // A grant that simply lapsed is a different fact from one someone withdrew.
    expect(await screen.findByText('Expired')).toBeInTheDocument()
    expect(screen.queryByText('Revoked')).not.toBeInTheDocument()
  })

  it('offers no revoke control on a grant that is already revoked', async () => {
    grantsFn.mockResolvedValue([
      { ...grants[0]!, active: false, revoked_at: new Date().toISOString(), revoked_by: 'Admin' },
    ])
    renderPage(<GrantsPanel />)

    await screen.findByText('Revoked')
    // The row stays listed as history; a second Revoke button on it would be dead.
    expect(screen.queryByRole('button', { name: 'Revoke' })).not.toBeInTheDocument()
  })

  it('hides grant/revoke controls without the write permissions', async () => {
    perms = new Set(['mda-access.view'])
    grantsFn.mockResolvedValue(grants)

    renderPage(<GrantsPanel />)

    await screen.findByText('Amina Bello')
    expect(screen.queryByRole('button', { name: 'Grant access' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull()
  })

  it('blocks users without mda-access.view', () => {
    perms = new Set()
    renderPage(<GrantsPanel />)
    expect(screen.getByText(/do not have permission to view access to other MDAs/i)).toBeInTheDocument()
    expect(grantsFn).not.toHaveBeenCalled()
  })
})
