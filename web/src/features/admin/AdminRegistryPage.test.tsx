import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { AdminRegistryPage } from './AdminRegistryPage'
import { adminApi } from './api'
import { dashboardApi } from '@/features/dashboard/api'
import { importApi } from '@/features/registry/api'

// Compose, don't reimplement: mock the EXISTING data layers (reporting aggregates +
// Phase 2 imports) and assert the section drives them.
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { get: vi.fn(), opsMetrics: vi.fn(), export: vi.fn() },
  filterParams: () => ({}),
}))
vi.mock('@/features/registry/api', () => ({ importApi: { search: vi.fn() } }))
vi.mock('@/features/mdas/api', () => ({ mdaApi: { list: vi.fn() } }))
vi.mock('./api', () => ({ adminApi: { summary: vi.fn() } }))

const perms = { value: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: 'system_administrator' }, name: 'Admin' },
    hasPermission: (p: string) => perms.value.includes(p),
  }),
}))

const getDashboard = dashboardApi.get as Mock
const getSummary = adminApi.summary as Mock
const searchImports = importApi.search as Mock

const dashboardPayload = {
  scope: { kind: 'state_wide', label: 'State-wide', tier: 'statewide' as const },
  computed_at: new Date().toISOString(),
  min_cell_size: 5,
  metrics: {
    registry: {
      beneficiaries: {
        total: 15_402,
        by_status: { active: 15_000, flagged: 380, suspended: 22 },
        by_source: { excel: 14_402, manual: 1_000 },
        by_lga: { dutse: 8_000, hadejia: 7_402 },
      },
      households: { total: 4_120, by_lga: { dutse: 2_500 } },
    },
    programmes: { total: 8, active: 8 },
    duplicates: { matches_surfaced: 240, resolved_new: 150, resolved_served: 70, resolved_skipped: 20 },
    benefits: {
      disbursed: { benefit_count: 0, total_value: 0, total_quantity: '0' },
      budget: { allocated: 0, utilized_value: 0, utilized_quantity: '0', benefit_count: 0, remaining: 0, utilization_rate: null },
      by_type: [],
    },
    referrals: null,
    grievances: null,
    coverage: [],
    population: {
      total_households: 4_120, total_individuals: 15_402, net_unique_served: 9_000,
      new_registrations_period: 320, lgas_covered: 12, wards_covered: 44, period_days: 30,
    },
    household_size: { total_households: 4_120, households_with_members: 4_000, average_size: 4.25, bands: {} },
    registry_quality: {
      total: 15_402, verified: 15_000, pending: 380, suspended: 22, duplicates_detected: 240,
      nin_completeness: 0.82, phone_completeness: 0.91, data_completeness: 0.88,
    },
  },
}

const summaryPayload = {
  generated_at: new Date().toISOString(),
  kpis: {},
  adoption_trend: [],
  registry: {
    imports_total: 30, imports_completed: 26, imports_failed: 3, imports_in_progress: 1,
    rows_total: 1_000, rows_valid: 940, rows_invalid: 60, validation_rate: 0.94,
    duplicates_surfaced: 240, duplicates_resolved: 225, duplicates_pending: 15, duplicate_rate: 0.24,
  },
  alerts: [],
  recent_activity: [],
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <AdminRegistryPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Admin console: Registry (read-only oversight)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms.value = ['dashboard.view', 'beneficiary.view', 'beneficiary.create']
    getDashboard.mockResolvedValue(dashboardPayload)
    getSummary.mockResolvedValue(summaryPayload)
    searchImports.mockResolvedValue({
      items: [
        {
          id: 'b1', original_filename: 'health.xlsx', status: 'completed', owner_mda_id: 'm1', created_at: '2026-12-01T08:00:00Z',
          summary: { total_rows: 180, valid_rows: 125, committed_rows: 120 },
        },
      ],
      pagination: { page: 1, per_page: 10, total: 1, total_pages: 1 },
    })
  })

  /* ------------------------------------------------------------------ people */

  it('shows the registry from the existing reporting aggregates', async () => {
    renderPage()

    expect(await screen.findByText('LGAs covered')).toBeInTheDocument()
    expect(getDashboard).toHaveBeenCalled()
    expect(screen.getByText('4,120')).toBeInTheDocument()
    expect(screen.getByText('New in 30 days')).toBeInTheDocument()

    const sources = screen.getByRole('region', { name: 'Where records came from' })
    expect(sources).toHaveTextContent('14,402 Excel upload')
    expect(sources).toHaveTextContent('1,000 Typed in')
  })

  it('switches the map between people, benefits and value', async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole('group', { name: 'Map of people by LGA' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Benefits' }))
    expect(screen.getByRole('button', { name: 'Benefits' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says so when no one is registered', async () => {
    const empty = structuredClone(dashboardPayload)
    empty.metrics.registry.beneficiaries.total = 0
    getDashboard.mockResolvedValue(empty)
    renderPage()

    expect(await screen.findByText('No one is registered yet')).toBeInTheDocument()
  })

  /* ----------------------------------------------------------------- quality */

  it('shows how complete records are and what duplicate checks found', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Data quality' }))

    const complete = await screen.findByRole('region', { name: 'How complete records are' })
    expect(complete).toHaveTextContent(/All fields.*88%/)
    expect(complete).toHaveTextContent(/Has a NIN.*82%/)
    expect(complete).toHaveTextContent(/Has a phone number.*91%/)
    expect(complete).toHaveTextContent(/Imported rows accepted.*94%/)

    const duplicates = screen.getByRole('region', { name: 'Possible duplicates' })
    expect(duplicates).toHaveTextContent('70 already registered')
    expect(duplicates).toHaveTextContent('15 waiting')
    expect(duplicates).toHaveTextContent('24% of imported rows')
  })

  /* ----------------------------------------------------------------- imports */

  it('is read only: the import list offers no upload and no changes', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Imports' }))

    expect(await screen.findByText('health.xlsx')).toBeInTheDocument()
    // The admin holds beneficiary.create, yet nothing here uploads: bulk ingestion
    // belongs to an acting MDA, not the console.
    expect(screen.queryByRole('button', { name: /upload|delete|edit|approve|resolve|merge/i })).not.toBeInTheDocument()
  })

  it('searches and filters every import on the server', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('tab', { name: 'Imports' }))
    await screen.findByText('health.xlsx')

    await user.selectOptions(screen.getByLabelText('All statuses'), 'failed')
    await waitFor(() => expect(searchImports).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'failed', page: 1 })))

    await user.type(screen.getByLabelText('Search files'), 'women')
    await waitFor(() => expect(searchImports).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'women' })))
  })

  it('shows aggregates only: no beneficiary identifiers anywhere', async () => {
    const user = userEvent.setup()
    const { container } = renderPage()
    await screen.findByText('LGAs covered')

    for (const name of ['People', 'Data quality']) {
      await user.click(screen.getByRole('tab', { name }))
      expect(screen.queryByText(/\bBVN\b|Full name|Date of birth/i)).toBeNull()
      // No 11-digit identifier-looking strings rendered.
      expect(container.textContent ?? '').not.toMatch(/\b\d{11}\b/)
    }
  })

  /* -------------------------------------------------------- permission gating */

  it('blocks the section without dashboard.view and never fetches', () => {
    perms.value = []
    renderPage()

    expect(screen.getByText(/do not have permission/i)).toBeInTheDocument()
    expect(getDashboard).not.toHaveBeenCalled()
    expect(getSummary).not.toHaveBeenCalled()
  })
})
