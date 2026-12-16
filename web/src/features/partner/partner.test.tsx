import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { dashboardApi } from '@/features/dashboard/api'
import type { DashboardResponse, PartnerFunding, PartnerProgramme } from '@/features/dashboard/types'
import { MapPage } from '@/features/executive/MapPage'
import { ProgrammesPage } from '@/features/executive/ProgrammesPage'
import { makeCoverage, makeExecutivePayload } from '@/features/executive/testData'
import { gisApi } from '@/features/gis/api'
import { AgenciesPage } from './AgenciesPage'
import { OverviewPage } from './OverviewPage'
import { PartnerLayout } from './PartnerLayout'
import { PeoplePage } from './PeoplePage'
import { ProgrammePage } from './ProgrammePage'

vi.mock('@/features/dashboard/api', async (original) => ({
  ...(await original<typeof import('@/features/dashboard/api')>()),
  dashboardApi: { get: vi.fn(), export: vi.fn() },
}))
vi.mock('@/features/gis/api', () => ({ gisApi: { coverage: vi.fn() } }))

const auth = { role: 'development_partner', denied: '' }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: auth.role } },
    hasPermission: (permission: string) => permission !== auth.denied,
  }),
}))

const get = dashboardApi.get as Mock
const coverage = gisApi.coverage as Mock

/** Two funded programmes: one ended with money left, one far behind with a tiny group. */
function makeFunding(): PartnerFunding {
  const programme = (over: Partial<PartnerProgramme>): PartnerProgramme => ({
    programme_id: 'p-a',
    name: 'cash_transfer',
    type: 'individual',
    status: 'active',
    mdas: [],
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    allocated: 0,
    delivered_value: 0,
    remaining: 0,
    utilization_rate: null,
    target: 0,
    reached: 0,
    coverage_absolute: 0,
    completion_rate: null,
    interventions: 0,
    avg_benefit_value: null,
    cost_per_beneficiary: null,
    delivery_series: [{ month: '2026-06', value: 5_000_000 }],
    status_light: 'on_track',
    output_indicators: [],
    activities: [],
    ...over,
  })
  const activity = (id: string, mda: string, allocated: number, delivered: number, shared = false) => ({
    activity_id: id,
    name: id,
    mda,
    status: 'active',
    co_funded_by_government: shared,
    target: 100,
    reached: 50,
    completion_rate: 0.5,
    coverage_absolute: 50,
    allocated,
    delivered_value: delivered,
    remaining: allocated - delivered,
    cost_per_beneficiary: null,
    traffic_light: 'yellow' as const,
  })

  return {
    allocated: 180_000_000,
    delivered_value: 131_000_000,
    remaining: 49_000_000,
    utilization_rate: 0.7278,
    funded_programmes: 2,
    funded_activities: 3,
    active_activities: 3,
    implementing_mdas: 2,
    lgas_covered: 3,
    wards_covered: 5,
    net_unique_reached: 8420,
    target: 9000,
    reach_vs_target: 0.93,
    cost_per_beneficiary: 15_558,
    reach: { households_reached: 2400, women_reached: 4600, children_reached: 3000 },
    coverage_bands: {
      basis: 'absolute',
      thresholds: { green_min: 1000, yellow_min: 250 },
      summary: { green: 0, yellow: 0, red: 0 },
      areas: [],
    },
    funding_by_partner: [],
    programme_overlap: {
      count: 1,
      cells: [{ programme_id: 'p-a', programme: 'cash_transfer', lga: 'Birnin Kudu', other_funders: 1, other_mdas: 2 }],
    },
    programmes: [
      programme({
        activities: [
          activity('a-a1', 'Ministry of Health', 60_000_000, 30_000_000, true),
          activity('a-a2', 'Ministry of Health', 40_000_000, 20_000_000),
        ],
        output_indicators: [{ benefit_type: 'cash', interventions: 70, beneficiaries: 60, women: 40, children: 3 }],
      }),
      programme({ programme_id: 'p-b', activities: [activity('a-b1', 'Save the Children', 50_000_000, 10_000_000)] }),
    ],
    output_indicators: [{ benefit_type: 'cash', interventions: 70, beneficiaries: 60, women: 40, children: 3 }],
    registry: {
      total_individuals: 8541,
      total_households: 2400,
      verified: 8500,
      pending: 41,
      suspended: 0,
      duplicate_records: 0,
      new_registrations: 0,
      updated_records: 0,
      period_days: 30,
      demographics: {
        by_gender: {},
        gender_known: 0,
        female_pct: null,
        age_bands: {},
        by_lga: {},
        household_size: {
          total_households: 2400,
          households_with_members: 2400,
          average_size: 3,
          bands: { '1': 900, '2-3': 1000, '4-6': 400, '7+': 100 },
        },
      },
      funnel: { registered: 8541, enrolled: 8500, receiving: 8420 },
      quality: {
        verification_rate: 0.99,
        duplicate_rate: 0,
        data_completeness: 0.9,
        nin_linkage: 0.9,
        missing: { nin: 854, phone: 0, date_of_birth: 0, gender: 0, lga: 0 },
      },
    },
    coordination: {
      landscape: { funders: 2, implementing_agencies: 2, delivering_agencies: 2 },
      funding_by_partner: [
        {
          partner_id: 'u-1',
          name: 'World Bank',
          is_self: true,
          allocated: 180_000_000,
          delivered_value: 131_000_000,
          net_unique_reached: 8420,
          funded_programmes: 2,
          shared_programmes: 2,
        },
        {
          partner_id: 'u-2',
          name: 'UNICEF',
          is_self: false,
          allocated: null,
          delivered_value: null,
          net_unique_reached: null,
          funded_programmes: null,
          shared_programmes: 1,
        },
      ],
      agencies: [
        { id: 'm-1', name: 'Ministry of Health', kind: 'government', activities: 3, programmes: 1 },
        { id: 'm-2', name: 'Save the Children', kind: 'partner', activities: 1, programmes: 1 },
      ],
    },
  }
}

function makePayload(change: (payload: DashboardResponse) => void = () => {}): DashboardResponse {
  const payload = makeExecutivePayload()
  payload.scope = { kind: 'partner', label: 'Funded programmes', tier: 'partner' }
  Object.assign(payload.metrics, {
    partner_funding: makeFunding(),
    referrals: null,
    grievances: null,
    duplicates: null,
    coordination: null,
    programme_performance: payload.metrics.programme_performance!.filter((item) => item.activities.length > 0),
  })
  change(payload)
  return payload
}

function Address() {
  const { pathname, search } = useLocation()
  return <output data-testid="address">{pathname + search}</output>
}
const address = () => screen.getByTestId('address').textContent

function open(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Address />
          <Routes>
            <Route path="/partner" element={<PartnerLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="programmes" element={<ProgrammesPage />} />
              <Route path="programmes/:id" element={<ProgrammePage />} />
              <Route path="registry" element={<PeoplePage />} />
              <Route path="coordination" element={<AgenciesPage />} />
              <Route path="investment" element={<MapPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.role = 'development_partner'
  auth.denied = ''
  get.mockResolvedValue(makePayload())
  coverage.mockResolvedValue(makeCoverage())
})

describe('getting in', () => {
  it('asks for nothing when the reader is not a development partner', () => {
    auth.role = 'mda_admin'
    open('/partner')
    expect(screen.getByText('This view is for development partners')).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
    expect(coverage).not.toHaveBeenCalled()
  })

  it('explains itself to a partner with nothing funded yet', async () => {
    get.mockResolvedValue(makePayload((payload) => (payload.metrics.partner_funding!.funded_activities = 0)))
    open('/partner')
    expect(await screen.findByText('No funding recorded yet')).toBeInTheDocument()
  })
})

describe('the overview', () => {
  it('leads with value delivered against what was committed', async () => {
    open('/partner')
    const hero = await screen.findByRole('region', { name: 'Support delivered with your funding' })
    expect(hero).toHaveTextContent('₦1.3M')
    expect(hero).toHaveTextContent('73% of the ₦1.8M you committed')
    expect(within(hero).getByText('8,420')).toBeInTheDocument()
  })

  it('raises what a funder would act on and links to it', async () => {
    open('/partner')
    const panel = await screen.findByRole('region', { name: 'Needs attention' })
    expect(panel).toHaveTextContent('121People are enrolled but not yet supported')
    await userEvent.click(within(panel).getByRole('link', { name: 'See where' }))
    expect(address()).toBe('/partner/coordination')
  })

  it('says nothing about leftover funding while a period is chosen', async () => {
    const ended = (payload: DashboardResponse) => {
      payload.metrics.programme_performance![0].end_date = '2026-01-31'
    }
    get.mockResolvedValue(makePayload(ended))
    const { unmount } = open('/partner')
    expect(await screen.findByText('Programme has ended with funding left')).toBeInTheDocument()
    unmount()

    get.mockResolvedValue(makePayload((payload) => (ended(payload), (payload.filters!.year = 2026))))
    open('/partner?year=2026')
    await screen.findByRole('region', { name: 'Needs attention' })
    expect(screen.queryByText('Programme has ended with funding left')).not.toBeInTheDocument()
  })

  it('never calls delivered value spending', async () => {
    for (const path of ['/partner', '/partner/programmes', '/partner/coordination']) {
      const { container, unmount } = open(path)
      await screen.findByRole('button', { name: 'Filter' })
      expect(container.textContent).not.toMatch(/\bspen[dt]|\bused\b|disburse/i)
      unmount()
    }
  })
})

describe('the other pages', () => {
  it('opens a programme inside the partner pages, with what was delivered', async () => {
    open('/partner/programmes')
    await userEvent.click((await screen.findAllByRole('link', { name: /Cash Transfer/ }))[0])
    expect(address()).toBe('/partner/programmes/p-a')
    expect(screen.getByText(/Government shares the cost/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'People helped, by type of support' })).toHaveTextContent('40 women, 3 children')
  })

  it('hides activities from a partner who may not see them', async () => {
    auth.denied = 'activity.view'
    open('/partner/programmes/p-a')
    await screen.findByRole('heading', { level: 1, name: 'Cash Transfer' })
    expect(screen.queryByText('Cash round Q1')).not.toBeInTheDocument()
  })

  it('names other funders without their amounts, and tells agencies from partners', async () => {
    open('/partner/coordination')
    const funders = await screen.findByRole('region', { name: 'Who funds your programmes' })
    expect(funders).toHaveTextContent('World Bank (you)2UNICEF1')
    expect(funders).not.toHaveTextContent('₦')
    const runners = screen.getByRole('region', { name: 'Activities in the same programmes' })
    expect(runners).toHaveTextContent('Save the ChildrenDevelopment partner, 1 programme')
    const through = screen.getByRole('region', { name: 'Your funding delivered, by agency' })
    expect(through).toHaveTextContent('Ministry of Health₦500K of ₦1M50%')
  })

  it('takes an overlap to its place on the map', async () => {
    open('/partner/coordination')
    const overlaps = await screen.findByRole('region', { name: 'Where others run the same programme' })
    expect(overlaps).toHaveTextContent('1 other funder, 2 other agencies')
    await userEvent.click(within(overlaps).getByRole('link', { name: 'See on map' }))
    expect(address()).toBe('/partner/investment?area=Birnin+Kudu')
    expect(screen.getByRole('region', { name: 'Birnin Kudu' })).toBeInTheDocument()
  })

  it('maps committed budget, and never offers the register', async () => {
    const rows = makeCoverage()
    rows.rows.find((row) => row.name === 'dutse')!.funding_allocated = 50_000_000
    coverage.mockResolvedValue(rows)
    open('/partner/investment?measure=registered')
    const choices = await screen.findByRole('group', { name: 'Show on the map' })
    expect(within(choices).getAllByRole('button').map((button) => button.textContent)).toEqual(['Supported', 'Value', 'Committed'])
    await userEvent.click(within(choices).getByRole('button', { name: 'Committed' }))
    expect(screen.getByRole('button', { name: 'Dutse: ₦500K committed' })).toBeInTheDocument()
    expect(screen.getByText(/counts its full budget in each/)).toBeInTheDocument()
  })

  it('withholds small groups', async () => {
    get.mockResolvedValue(makePayload((payload) => (payload.min_cell_size = 5)))
    open('/partner/registry')
    const types = await screen.findByRole('region', { name: 'People helped, by type of support' })
    expect(types).toHaveTextContent('40 women, under 5 children')
  })
})

it('sends the filter with the exported file', async () => {
  open('/partner?year=2026')
  await userEvent.click(await screen.findByRole('button', { name: 'Export' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'PDF' }))
  expect(dashboardApi.export).toHaveBeenCalledWith('pdf', expect.objectContaining({ year: 2026 }))
})
