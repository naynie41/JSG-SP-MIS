import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MdaReportsDashboard } from './MdaReportsDashboard'
import { dashboardApi } from '@/features/dashboard/api'
import type { DashboardResponse } from '@/features/dashboard/types'

vi.mock('@/features/dashboard/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/dashboard/api')>()),
  dashboardApi: { get: vi.fn(), opsMetrics: vi.fn(), export: vi.fn() },
}))

const get = dashboardApi.get as Mock

function response(overrides: Partial<DashboardResponse> = {}, metrics: Record<string, unknown> = {}): DashboardResponse {
  return {
    scope: { kind: 'mda', label: 'Ministry of Health', tier: 'operational' },
    computed_at: '2026-09-14T09:30:00+01:00',
    min_cell_size: null,
    filter_options: { programmes: [], mdas: [], lgas: ['dutse', 'gumel'], wards: [], years: [2026, 2025] },
    metrics: {
      registry: {
        beneficiaries: {
          total: 50,
          by_status: { active: 45, flagged: 5 },
          by_source: { excel: 30, kobo: 20 },
          by_lga: { dutse: 30, gumel: 20 },
        },
        households: { total: 12, by_lga: {} },
      },
      coverage: [],
      programmes: { total: 4, active: 3, activities_total: 9, activities_active: 6 },
      duplicates: { matches_surfaced: 7, resolved_new: 0, resolved_served: 0, resolved_skipped: 0 },
      benefits: {
        disbursed: { benefit_count: 80, total_value: 12_000_000, total_quantity: '0' },
        budget: { allocated: 0, utilized_value: 0 },
        by_type: [{ key: 'cash', benefit_count: 60, total_value: 9_000_000, total_quantity: '0' }],
      },
      population: { total_households: 12, total_individuals: 50, net_unique_served: 40, new_registrations_period: 15, lgas_covered: 2, wards_covered: 3, period_days: 30 },
      demographics: {
        total: 50,
        by_gender: { female: 30, male: 18, unspecified: 2 },
        gender_known: 48,
        female_pct: 0.625,
        age_bands: { children: 10, youth: 20, adults: 15, elderly: 5, unknown: 0 },
        // Deliberately sums to 48, not 50: the two unspecified genders cannot be placed
        // on a pyramid, and the card has to account for the difference rather than
        // quietly imply everyone is shown.
        gender_by_age: [
          { key: 'elderly', band: '60+', female: 3, male: 2 },
          { key: 'adults', band: '35–59', female: 9, male: 6 },
          { key: 'youth', band: '18–34', female: 12, male: 8 },
          { key: 'children', band: '0–17', female: 6, male: 2 },
        ],
        household_vs_individual: { in_household: 40, individual: 10 },
      },
      household_size: { total_households: 12, households_with_members: 12, average_size: 3.33, bands: { '1': 2, '2-3': 5, '4-6': 3, '7+': 2 } },
      registry_quality: {
        total: 50,
        verified: 45,
        pending: 5,
        suspended: 0,
        duplicates_detected: 7,
        nin_completeness: 0.8,
        phone_completeness: 0.4,
        data_completeness: 0.7,
      },
      programme_performance: [
        {
          programme_id: 'p1',
          name: 'cash transfer',
          status: 'active',
          mdas: [],
          start_date: null,
          end_date: null,
          target: 50,
          reached: 45,
          completion_rate: 0.9,
          coverage_absolute: 45,
          budget: { allocated: 1_000_000, spent: 600_000, remaining: 400_000, utilization_rate: 0.6 },
          cost_per_beneficiary: null,
          traffic_light: 'green',
          activities: [],
        },
      ],
      trends: {
        months: ['2026-07', '2026-08', '2026-09'],
        registrations: [
          { month: '2026-07', value: 10 },
          { month: '2026-08', value: 25 },
          { month: '2026-09', value: 15 },
        ],
        beneficiaries_cumulative: [
          { month: '2026-07', value: 10 },
          { month: '2026-08', value: 35 },
          { month: '2026-09', value: 50 },
        ],
        disbursement: [
          { month: '2026-07', value: 2_000_000 },
          { month: '2026-08', value: 4_000_000 },
          { month: '2026-09', value: 6_000_000 },
        ],
        programme_growth: [],
      },
      ...metrics,
    } as unknown as DashboardResponse['metrics'],
    ...overrides,
  }
}

function renderDashboard(canExport = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MdaReportsDashboard canExport={canExport} />
      </ToastProvider>
    </QueryClientProvider>,
  )
}

const ready = () => screen.findByText('People registered', { selector: 'dt' })
/** The panel a chart sits in. */
const card = async (name: string) => (await screen.findByRole('heading', { name })).closest('section')!

/** This organisation’s own figures (FR-DSH-01). Every chart can be read as a table. */
describe('MdaReportsDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    get.mockResolvedValue(response())
  })

  it('leads with the headline figures', async () => {
    renderDashboard()
    await ready()

    const figure = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling
    expect(figure('People registered')).toHaveTextContent('50')
    expect(figure('People served')).toHaveTextContent('40')
    expect(figure('Benefits delivered')).toHaveTextContent('80')
  })

  it('reads the unfiltered snapshot first, once', async () => {
    renderDashboard()
    await ready()

    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith(undefined)
  })

  it('plots registrations and value delivered as separate charts, each with its own scale', async () => {
    renderDashboard()
    for (const title of ['Total registered', 'New registrations', 'Value delivered']) {
      expect(await card(title)).toBeInTheDocument()
    }
  })

  it('gives a chart a table view', async () => {
    const user = userEvent.setup()
    renderDashboard()

    const trend = await card('New registrations')
    await user.click(within(trend).getByRole('button', { name: 'Show New registrations as a table' }))

    const table = within(trend).getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    expect(within(table).getByRole('row', { name: /August 2026/ })).toHaveTextContent('25')
  })

  it('shows how many records hold each detail', async () => {
    renderDashboard()

    const quality = await card('Records with each detail')
    expect(quality).toHaveTextContent('80%')
    expect(quality).toHaveTextContent('40%')
  })

  it('shows who is registered: gender, age and household size', async () => {
    renderDashboard()

    expect(await card('Women and men')).toHaveTextContent('30')
    const age = await card('Age and gender')
    expect(within(age).getByRole('group', { name: 'People by age and gender' })).toBeInTheDocument()
    expect(await card('Household size')).toBeInTheDocument()
  })

  it('ranks and maps people by LGA', async () => {
    const user = userEvent.setup()
    renderDashboard()

    const panel = await card('By LGA')
    await user.click(within(panel).getByRole('button', { name: 'Show By LGA as a table' }))
    expect(within(panel).getByRole('row', { name: /Dutse/ })).toHaveTextContent('30')
  })

  it('shows how each programme is doing against target and budget', async () => {
    renderDashboard()

    expect(await card('People reached against target')).toHaveTextContent('90%')
    expect(await card('Budget delivered by programme')).toHaveTextContent('60%')
  })

  it('narrows every figure through the filter', async () => {
    const user = userEvent.setup()
    renderDashboard()
    await ready()

    await user.selectOptions(screen.getByLabelText('All LGAs'), 'dutse')

    await waitFor(() => expect(get).toHaveBeenCalledWith(expect.objectContaining({ lga: 'dutse' })))
  })

  it('exports the dashboard as a PDF only, with the filter in force', async () => {
    const user = userEvent.setup()
    ;(dashboardApi.export as Mock).mockResolvedValue(undefined)
    renderDashboard()
    await ready()

    // No format choice: the export is this dashboard on paper.
    expect(screen.queryByLabelText('Export as')).not.toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('All LGAs'), 'gumel')
    await user.click(screen.getByRole('button', { name: 'Export PDF' }))

    await waitFor(() =>
      expect(dashboardApi.export).toHaveBeenCalledWith('pdf', expect.objectContaining({ lga: 'gumel' }), 'mda-dashboard.pdf'),
    )
  })

  it('offers the export only to a caller who may export', async () => {
    renderDashboard(false)
    await ready()

    expect(screen.queryByRole('button', { name: /export pdf/i })).not.toBeInTheDocument()
  })

  it('withholds small groups on a tier where the server publishes a minimum', async () => {
    get.mockResolvedValue(
      response({ min_cell_size: 5 }, {
        registry: {
          beneficiaries: { total: 50, by_status: {}, by_source: {}, by_lga: { dutse: 47, gumel: 3 } },
          households: { total: 12, by_lga: {} },
        },
      }),
    )
    const user = userEvent.setup()
    renderDashboard()

    const panel = await card('By LGA')
    await user.click(within(panel).getByRole('button', { name: 'Show By LGA as a table' }))
    expect(within(panel).getByRole('row', { name: /Gumel/ })).toHaveTextContent('Under 5')
  })

  it('says a breakdown is empty rather than drawing an empty chart', async () => {
    get.mockResolvedValue(
      response({}, {
        benefits: {
          disbursed: { benefit_count: 0, total_value: 0, total_quantity: '0' },
          budget: { allocated: 0, utilized_value: 0 },
          by_type: [],
        },
      }),
    )
    renderDashboard()

    expect(within(await card('Benefits by type')).getByText('Nothing recorded yet')).toBeInTheDocument()
  })
})
