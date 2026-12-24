import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { dashboardApi } from '@/features/dashboard/api'
import { gisApi } from '@/features/gis/api'
import { AgenciesPage } from './AgenciesPage'
import { ExecutiveLayout } from './ExecutiveLayout'
import { MapPage } from './MapPage'
import { OverviewPage } from './OverviewPage'
import { PeoplePage } from './PeoplePage'
import { ProgrammePage } from './ProgrammePage'
import { ProgrammesPage } from './ProgrammesPage'
import { makeCoverage, makeExecutivePayload } from './testData'

vi.mock('@/features/dashboard/api', async (original) => ({
  ...(await original<typeof import('@/features/dashboard/api')>()),
  dashboardApi: { get: vi.fn(), export: vi.fn() },
}))
vi.mock('@/features/gis/api', () => ({ gisApi: { coverage: vi.fn() } }))

const auth = { role: 'executive', canExport: true }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: auth.role } },
    hasPermission: (permission: string) => permission !== 'reporting.export' || auth.canExport,
  }),
}))

const get = dashboardApi.get as Mock
const coverage = gisApi.coverage as Mock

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
            <Route path="/executive" element={<ExecutiveLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="programmes" element={<ProgrammesPage />} />
              <Route path="programmes/:id" element={<ProgrammePage />} />
              <Route path="registry" element={<PeoplePage />} />
              <Route path="coordination" element={<AgenciesPage />} />
              <Route path="coverage" element={<MapPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.role = 'executive'
  auth.canExport = true
  get.mockResolvedValue(makeExecutivePayload())
  coverage.mockResolvedValue(makeCoverage())
})

describe('getting in', () => {
  it('asks for nothing when the reader is not an executive', () => {
    auth.role = 'mda_admin'
    open('/executive')
    expect(screen.getByText('This view is for state executives')).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
    expect(coverage).not.toHaveBeenCalled()
  })

  it('says so when figures do not load, and loads them on a second try', async () => {
    coverage.mockRejectedValueOnce(new Error('down'))
    open('/executive')
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'People supported' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledTimes(1)
  })
})

describe('the pages', () => {
  it('leads with people counted once', async () => {
    open('/executive')
    const hero = await screen.findByRole('region', { name: 'People supported' })
    expect(within(hero).getByText('8,420')).toBeInTheDocument()
    expect(within(hero).getByText('3 of 27')).toBeInTheDocument()
    expect(screen.queryByText('11,900')).not.toBeInTheDocument()
  })

  it('opens the far-behind programmes from what needs attention, then one of them', async () => {
    open('/executive')
    await userEvent.click(await screen.findByRole('link', { name: 'See which' }))
    const panel = screen.getByRole('region', { name: 'Far behind' })
    expect(within(panel).queryByText('Cash Transfer')).not.toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('link', { name: /School Feeding/ }))
    expect(screen.getByRole('heading', { level: 1, name: 'School Feeding' })).toBeInTheDocument()
    expect(screen.getByText('Term 1 feeding')).toBeInTheDocument()
  })

  it('splits the funding by who pays, and names the top five partners on request', async () => {
    open('/executive')
    const panel = await screen.findByRole('region', { name: 'Total funding' })
    expect(panel).toHaveTextContent('Government')
    expect(panel).toHaveTextContent('Philanthropists')
    expect(panel).toHaveTextContent('Source not recorded')
    expect(within(panel).queryByText('World Bank')).not.toBeInTheDocument()

    const partners = within(panel).getByRole('button', { name: 'Development partners' })
    expect(partners).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(partners)
    expect(partners).toHaveAttribute('aria-expanded', 'true')
    expect(panel).toHaveTextContent('Top 5 of 6 partners')
    expect(within(panel).getByText('World Bank')).toBeInTheDocument()
    expect(within(panel).getByText('WFP')).toBeInTheDocument()
    expect(within(panel).queryByText('GIZ')).not.toBeInTheDocument()

    await userEvent.click(partners)
    expect(within(panel).queryByText('World Bank')).not.toBeInTheDocument()
  })

  it('lists the funding partners on the agencies page from the same figures as the overview', async () => {
    open('/executive/coordination')
    const panel = await screen.findByRole('region', { name: 'Funding partners' })
    expect(panel).toHaveTextContent('committed by World Bank')
    expect(panel).toHaveTextContent('2 programmes funded')
    expect(panel).toHaveTextContent('1,600 people supported')
    expect(panel).toHaveTextContent('committed by GIZ')
    // Six partners in the funding figures, three in the old programme-level list: six proves the source.
    expect(within(panel).getAllByText(/^committed by /)).toHaveLength(6)
  })

  it('ranks the top performing MDAs by share of target, leaving out those without one', async () => {
    open('/executive')
    const panel = await screen.findByRole('region', { name: 'Top performing MDAs' })
    const names = within(panel)
      .getAllByRole('listitem')
      .map((row) => row.querySelector('strong')?.textContent)
    expect(names).toEqual(['1. Ministry of Humanitarian Affairs', '2. Ministry of Youth', '3. Ministry of Education'])
    expect(panel).toHaveTextContent('90%')
    expect(panel).not.toHaveTextContent('Ministry of Health')
  })

  it('shows the people from the SOCU register and how many were supported', async () => {
    open('/executive')
    const panel = await screen.findByRole('region', { name: 'From the SOCU register' })
    expect(panel).toHaveTextContent('2,500')
    expect(panel).toHaveTextContent('60% supported')
    expect(panel).toHaveTextContent('1,000 not yet')
  })

  it('says how to get SOCU figures when there are none', async () => {
    const empty = makeExecutivePayload()
    empty.metrics.socu = { registered: 0, households: 0, supported: 0, value: 0, lgas: 0 }
    get.mockResolvedValue(empty)
    open('/executive')
    const panel = await screen.findByRole('region', { name: 'From the SOCU register' })
    expect(panel).toHaveTextContent('No one has been registered from SOCU yet')
  })

  it('explains a programme that has no figures', async () => {
    open('/executive/programmes/nothing')
    expect(await screen.findByText('No figures for this programme')).toBeInTheDocument()
  })

  it('searches the programmes that have not started', async () => {
    open('/executive/programmes?show=waiting')
    await userEvent.type(await screen.findByRole('searchbox'), 'zzz')
    expect(screen.getByText('No programme matches')).toBeInTheDocument()
  })

  it('shows any chart as a table', async () => {
    open('/executive/registry')
    await userEvent.click(await screen.findByRole('button', { name: 'Show Household size as a table' }))
    expect(screen.getByRole('table', { name: 'Household size' })).toHaveTextContent('4–6 people1,700')
  })

  it('tells agencies’ cases apart', async () => {
    open('/executive/coordination')
    const requests = await screen.findByRole('region', { name: 'Requests to support people from another agency' })
    expect(requests).toHaveTextContent('50 approved10 declined20 waiting')
  })

  it('opens an area from the map, by pointer or keyboard', async () => {
    open('/executive/coverage')
    const dutse = await screen.findByRole('button', { name: 'Dutse: 120 people supported' })
    dutse.focus()
    await userEvent.keyboard('{Enter}')
    expect(address()).toBe('/executive/coverage?area=Dutse')
    expect(screen.getByRole('region', { name: 'Dutse' })).toHaveTextContent('Ministry of Education')
    await userEvent.click(screen.getByRole('button', { name: 'All areas' }))
    expect(address()).toBe('/executive/coverage')
  })

  it('fetches wards only when they are asked for', async () => {
    open('/executive/coverage')
    const wards = await screen.findByRole('button', { name: 'Wards' })
    expect(coverage.mock.calls.map(([level]) => level)).toEqual(['lga'])
    await userEvent.click(wards)
    await waitFor(() => expect(coverage.mock.calls.map(([level]) => level)).toEqual(['lga', 'ward']))
  })

  it('never prints a group the server wants withheld', async () => {
    get.mockResolvedValue({ ...makeExecutivePayload(), min_cell_size: 5 })
    open('/executive/coverage')
    expect(await screen.findByRole('button', { name: 'Gumel: Under 5 people supported' })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: 'Gumel: Under 5 supported, 300 registered' })).toHaveTextContent('Under 2%')
  })
})

describe('the filter', () => {
  it('goes to both requests, stays on links and can be cleared', async () => {
    open('/executive/programmes?show=far&lga=dutse')
    await screen.findByRole('link', { name: /School Feeding/ })
    expect(screen.getByText('Dutse', { selector: 'strong' })).toBeInTheDocument()
    expect(get.mock.calls[0][0]).toMatchObject({ lga: 'dutse' })
    expect(coverage).toHaveBeenCalledWith('lga', { lga: 'dutse' })
    expect(screen.getByRole('link', { name: /School Feeding/ })).toHaveAttribute('href', expect.stringContaining('lga=dutse'))
    await userEvent.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(address()).toBe('/executive/programmes?show=far')
  })

  it('applies a choice only when asked, and a month replaces a quarter', async () => {
    open('/executive/programmes')
    await userEvent.click(await screen.findByRole('button', { name: 'Filter' }))
    const dialog = screen.getByRole('dialog', { name: 'Filter' })
    await userEvent.selectOptions(within(dialog).getByLabelText('Quarter'), 'April to June')
    await userEvent.selectOptions(within(dialog).getByLabelText('Month'), 'March')
    expect(address()).toBe('/executive/programmes')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Show results' }))
    expect(address()).toBe('/executive/programmes?month=3')
  })
})

describe('export', () => {
  it('sends the filter with the chosen format', async () => {
    open('/executive?year=2026')
    await userEvent.click(await screen.findByRole('button', { name: 'Export' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'PDF' }))
    expect(dashboardApi.export).toHaveBeenCalledWith('pdf', expect.objectContaining({ year: 2026 }))
  })

  it('is not offered without the permission', async () => {
    auth.canExport = false
    open('/executive')
    await screen.findByRole('button', { name: 'Present' })
    expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument()
  })
})

describe('the presentation', () => {
  const present = async () => {
    open('/executive')
    await userEvent.click(await screen.findByRole('button', { name: 'Present' }))
    return screen.getByRole('dialog', { name: 'Presentation' })
  }
  const position = (deck: HTMLElement) => within(deck).getByRole('status').textContent

  it('moves by key and by section, stops at both ends and closes', async () => {
    const deck = await present()
    const total = Number(position(deck)!.split(' of ')[1])
    expect(total).toBeGreaterThan(12)

    await userEvent.keyboard('{ArrowLeft}')
    expect(position(deck)).toBe(`1 of ${total}`)
    await userEvent.keyboard('{ArrowRight}')
    expect(deck).toHaveTextContent('Support has reached 3 of 27 local government areas')
    await userEvent.keyboard('{End}{ArrowRight}')
    expect(position(deck)).toBe(`${total} of ${total}`)
    expect(deck).toHaveTextContent('What needs attention')
    await userEvent.click(within(deck).getByRole('button', { name: 'Programmes' }))
    expect(deck).toHaveTextContent('1 of 3 programmes under way are on track')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps small groups withheld on every slide', async () => {
    get.mockResolvedValue({ ...makeExecutivePayload(), min_cell_size: 5 })
    const deck = await present()
    const total = Number(position(deck)!.split(' of ')[1])
    for (let slide = 1; slide <= total; slide++) {
      for (const mark of within(deck).queryAllByLabelText(/^Gumel:/)) {
        expect(mark.getAttribute('aria-label')).toMatch(/^Gumel: Under 5 /)
      }
      expect(deck.textContent).not.toMatch(/undefined|NaN/)
      await userEvent.keyboard('{ArrowRight}')
    }
  })

  it('presents the funding, the partners, the SOCU register and the top performing MDAs', async () => {
    const deck = await present()
    const total = Number(position(deck)!.split(' of ')[1])
    const seen: string[] = []
    for (let slide = 1; slide <= total; slide++) {
      seen.push(within(deck).getByRole('heading', { level: 2 }).textContent ?? '')
      await userEvent.keyboard('{ArrowRight}')
    }
    expect(seen).toContain('56% of the ₦1.8M funding comes from government')
    expect(seen).toContain('Development partners have committed ₦660K')
    expect(seen).toContain('60% of the people from the SOCU register have been supported')
    expect(seen).toContain('Top performing MDAs: Ministry of Humanitarian Affairs leads at 90% of its target')
  })

  it('has one slide when nobody is registered', async () => {
    const empty = makeExecutivePayload()
    empty.metrics.population!.total_individuals = 0
    get.mockResolvedValue(empty)
    const deck = await present()
    expect(position(deck)).toBe('1 of 1')
    expect(deck).toHaveTextContent('No people are registered yet')
  })
})
