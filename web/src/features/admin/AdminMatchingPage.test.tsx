import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { AdminMatchingPage } from './AdminMatchingPage'
import { adminApi } from './api'
import { matchingApi } from '@/features/registry/api'
import type { MatchingConfig } from '@/features/registry/types'

// Compose, don't reimplement: mock the EXISTING Phase 3 matching api layer and assert
// the console drives it — a publish must go to /matching/config, not a console store.
vi.mock('@/features/registry/api', () => ({
  matchingApi: { getConfig: vi.fn(), publish: vi.fn(), versions: vi.fn() },
}))
vi.mock('./api', () => ({
  adminApi: { registryRules: vi.fn() },
}))

const perms = { value: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: 'system_administrator' }, name: 'Admin' },
    hasPermission: (p: string) => perms.value.includes(p),
  }),
}))

const getConfig = matchingApi.getConfig as Mock
const publish = matchingApi.publish as Mock
const versions = matchingApi.versions as Mock
const registryRules = adminApi.registryRules as Mock

const activeConfig: MatchingConfig = {
  id: 'c2',
  version: 2,
  is_active: true,
  deterministic_rules: [['nin'], ['bvn']],
  fuzzy_fields: [
    { field: 'last_name', comparator: 'jaro_winkler', weight: 0.5 },
    { field: 'first_name', comparator: 'jaro_winkler', weight: 0.5 },
  ],
  review_threshold: 0.75,
  auto_accept_threshold: 0.92,
  exact_match_behaviour: 'confirm',
  description: 'Current',
  created_by: 'u1',
  created_at: null,
  updated_at: null,
}

const olderConfig: MatchingConfig = { ...activeConfig, id: 'c1', version: 1, is_active: false, description: 'First' }

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <AdminMatchingPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Admin console: Matching rules (composes Phase 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms.value = ['matching.view', 'matching.edit', 'dashboard.view']
    getConfig.mockResolvedValue(activeConfig)
    publish.mockResolvedValue({ ...activeConfig, id: 'c3', version: 3 })
    versions.mockResolvedValue([activeConfig, olderConfig])
    registryRules.mockResolvedValue({
      editable: false,
      policy: { identity: 'Present but malformed rejects the WHOLE row.', non_identity: 'Drops just that field.' },
      identity_fields: ['first_name', 'last_name', 'phone', 'nin', 'bvn'],
      non_identity_fields: ['date_of_birth', 'gender', 'lga'],
      fields: [
        { field: 'nin', identity: true, required: false, constraints: ['nullable', 'digits:11'] },
        { field: 'lga', identity: false, required: true, constraints: ['required', 'enum'] },
      ],
    })
  })

  it('edits the rules through the existing matching engine config', async () => {
    renderPage()

    // The next version is named from the one the engine is using.
    expect(await screen.findByRole('button', { name: 'Publish version 3' })).toBeInTheDocument()
    expect(getConfig).toHaveBeenCalled()
  })

  it('lists every version and marks the one in use', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Versions' }))

    const table = await screen.findByRole('table', { name: 'Versions' })
    expect(await within(table).findAllByText('NIN, then BVN')).toHaveLength(2)
    expect(within(table).getAllByText('In use')).toHaveLength(1)
    expect(within(table).getByText('Replaced')).toBeInTheDocument()
    expect(versions).toHaveBeenCalled()
  })

  it('shows the field checks as policy, never an editor', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Field checks' }))

    const nin = await screen.findByRole('row', { name: /^NIN/ })
    expect(within(nin).getByText('11 digits, not used before')).toBeInTheDocument()
    expect(within(nin).getByText('Row is rejected')).toBeInTheDocument()
    const lga = screen.getByRole('row', { name: /^LGA/ })
    expect(within(lga).getByText('Field is flagged')).toBeInTheDocument()
    expect(registryRules).toHaveBeenCalled()

    const panel = screen.getByRole('tabpanel')
    expect(within(panel).queryByRole('button')).toBeNull()
    expect(within(panel).queryByRole('textbox')).toBeNull()
  })

  it('lets a viewer read the rules but not change them', async () => {
    perms.value = ['matching.view', 'dashboard.view'] // no matching.edit
    renderPage()

    expect(await screen.findByLabelText('Review from')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /publish/i })).not.toBeInTheDocument()
  })

  it('blocks the section without matching.view', async () => {
    perms.value = ['dashboard.view']
    renderPage()

    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(getConfig).not.toHaveBeenCalled()
  })
})
