import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { AdminReportsDashboard } from './AdminReportsDashboard'
import { dashboardApi } from '@/features/dashboard/api'
import type { DashboardResponse } from '@/features/dashboard/types'

vi.mock('@/features/dashboard/api', async () => {
  const actual = await vi.importActual<typeof import('@/features/dashboard/api')>('@/features/dashboard/api')
  return { ...actual, dashboardApi: { get: vi.fn(), export: vi.fn(), opsMetrics: vi.fn() } }
})

const get = dashboardApi.get as Mock

const payload = (over: Partial<DashboardResponse['metrics']> = {}): DashboardResponse => ({
  scope: { kind: 'state_wide', label: 'State-wide', tier: 'statewide' },
  computed_at: '2026-09-18T09:00:00Z',
  live: false,
  min_cell_size: 5,
  filters: {
    year: null, quarter: null, month: null, programme_id: null, lga: null, ward: null, mda_id: null,
  },
  filter_options: {
    programmes: [{ id: 'p1', name: 'Cash Transfer' }],
    mdas: [{ id: 'm1', name: 'Ministry of Health' }, { id: 'm2', name: 'Ministry of Education' }],
    lgas: ['dutse'],
    wards: [],
    years: [2026],
  },
  metrics: {
    registry: { beneficiaries: { total: 8_420, by_status: { active: 8_000 }, by_source: { excel: 8_420 }, by_lga: { dutse: 8_420 } }, households: { total: 2_000, by_lga: {} } },
    programmes: { total: 6, active: 4 },
    duplicates: null,
    benefits: {
      disbursed: { benefit_count: 12, total_value: 50_000_000, total_quantity: '0' },
      budget: { allocated: 100_000_000, utilized_value: 50_000_000, utilized_quantity: '0', benefit_count: 12, remaining: 50_000_000, utilization_rate: 0.5 },
      by_type: [],
    },
    referrals: null,
    grievances: null,
    coverage: [],
    mda_delivery: [
      { mda_id: 'm1', mda: 'Ministry of Health', kind: 'government' as const, delivered_value: 40_000_000, deliveries: 9, reached: 900, allocated: 50_000_000, activities_total: 4, activities_active: 3 },
      { mda_id: 'm2', mda: 'Ministry of Education', kind: 'government' as const, delivered_value: 0, deliveries: 0, reached: 0, allocated: 20_000_000, activities_total: 2, activities_active: 1 },
    ],
    ...over,
  },
})

function renderBoard(canExport = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <AdminReportsDashboard canExport={canExport} />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

/** The state's figures in one place, with the filters and comparisons no other console gets. */
describe('AdminReportsDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    get.mockResolvedValue(payload())
  })

  it('leads with the state’s headline figures', async () => {
    renderBoard()

    expect(await screen.findByText('8,420')).toBeInTheDocument()
    expect(screen.getByText('50%')).toBeInTheDocument()
    expect(screen.getByText('of ₦1M')).toBeInTheDocument()
  })

  it('narrows every figure by MDA', async () => {
    const user = userEvent.setup()
    renderBoard()

    await user.selectOptions(await screen.findByLabelText('All MDAs'), 'm1')
    await waitFor(() => expect(get).toHaveBeenCalledWith(expect.objectContaining({ mda_id: 'm1' })))
  })

  it('compares how much of each MDA’s budget was delivered', async () => {
    const user = userEvent.setup()
    renderBoard()

    const card = await screen.findByRole('region', { name: 'Budget used by MDA' })
    expect(within(card).getByText('80%')).toBeInTheDocument()
    // An MDA that delivered nothing keeps its row — that is the finding.
    expect(within(card).getByText('Ministry of Education')).toBeInTheDocument()
    expect(within(card).getByText('0%')).toBeInTheDocument()

    await user.click(within(card).getByRole('button', { name: /table/i }))
    const table = within(card).getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Used' })).toBeInTheDocument()
    expect(within(table).getByText('₦500K')).toBeInTheDocument()
  })

  it('exports the board as a PDF, and only with the permission', async () => {
    const user = userEvent.setup()
    const { unmount } = renderBoard()

    await user.click(await screen.findByRole('button', { name: 'Export PDF' }))
    // 'board' is what makes this the page-with-charts PDF and not the executive
    // suite's sectioned export off the same endpoint.
    expect(dashboardApi.export).toHaveBeenCalledWith('pdf', undefined, 'state-dashboard.pdf', 'board')
    unmount()

    renderBoard(false)
    await screen.findByText('8,420')
    expect(screen.queryByRole('button', { name: 'Export PDF' })).toBeNull()
  })

  it('offers another try when the figures cannot be read', async () => {
    get.mockRejectedValue(new Error('offline'))
    renderBoard()

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
