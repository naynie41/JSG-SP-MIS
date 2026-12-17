import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { ReactNode } from 'react'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { dashboardApi } from '@/features/dashboard/api'
import { makeExecutivePayload } from '@/features/executive/testData'
import { referralApi } from '@/features/referrals/api'
import { OversightBeneficiariesPage } from './OversightBeneficiariesPage'
import { OversightOverviewPage } from './OversightOverviewPage'
import { OversightProgrammesPage } from './OversightProgrammesPage'
import { OversightReportsPage } from './OversightReportsPage'
import { OversightServiceDeliveryPage } from './OversightServiceDeliveryPage'

vi.mock('@/features/dashboard/api', async (original) => ({
  ...(await original<typeof import('@/features/dashboard/api')>()),
  dashboardApi: { get: vi.fn() },
}))
vi.mock('@/features/referrals/api', () => ({ referralApi: { list: vi.fn() } }))
// What every other list returns is covered beside that list; here it only has to settle.
vi.mock('@/lib/api/client', async (original) => ({
  ...(await original<typeof import('@/lib/api/client')>()),
  apiRequest: vi.fn().mockRejectedValue(new Error('not under test')),
  apiRequestList: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }),
}))

/** As seeded: M&E reads and exports; SP Coordination also keeps the catalogue. */
const MNE = [
  'dashboard.view',
  'programme.view',
  'activity.view',
  'beneficiary.view',
  'beneficiary-lookup.view',
  'benefit.view',
  'referral.view',
  'grievance.view',
  'reporting.view',
  'reporting.export',
]
const COORDINATION = [...MNE, 'programme.create', 'programme.edit']

const auth = { perms: MNE }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 'u-1', role: { key: 'mne_officer' }, mda: null },
    hasPermission: (permission: string) => auth.perms.includes(permission),
  }),
}))

function renderPage(ui: ReactNode, path = '/oversight') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

const tabs = () => screen.getAllByRole('tab').map((tab) => tab.textContent)

describe('oversight console', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.perms = MNE
    ;(dashboardApi.get as Mock).mockResolvedValue(makeExecutivePayload())
    ;(referralApi.list as Mock).mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } })
  })

  it('opens on the state figures, with the catalogue left to SP Coordination', async () => {
    const view = renderPage(<OversightOverviewPage />)
    expect(await screen.findByText('People registered')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New programme' })).not.toBeInTheDocument()
    view.unmount()

    auth.perms = COORDINATION
    renderPage(<OversightOverviewPage />)
    expect(await screen.findByRole('button', { name: 'New programme' })).toBeInTheDocument()
  })

  it('offers assigning programmes only to someone who may edit them', () => {
    const view = renderPage(<OversightProgrammesPage />)
    expect(tabs()).toEqual(['Programmes', 'Activities'])
    view.unmount()

    auth.perms = COORDINATION
    renderPage(<OversightProgrammesPage />)
    expect(tabs()).toEqual(['Programmes', 'Activities', 'Assign to MDAs'])
  })

  it('reads the register without offering to add to it', async () => {
    renderPage(<OversightBeneficiariesPage />)
    expect(tabs()).toEqual(['People', 'Uploads', 'Duplicates', 'Check a person'])
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument()
  })

  it('lists every agency’s referrals, not only those to or from the reader', async () => {
    renderPage(<OversightServiceDeliveryPage />, '/oversight/service-delivery?tab=referrals')
    await screen.findByText(/no referrals/i)

    // A direction means "to me" or "from me". This reader has no agency, so sending one
    // always came back empty.
    expect((referralApi.list as Mock).mock.calls[0][0]).not.toHaveProperty('direction', expect.any(String))
    expect(screen.queryByRole('tab', { name: 'Requests to serve' })).not.toBeInTheDocument()
  })

  it('hides building and monthly reports without the export permission', () => {
    auth.perms = MNE.filter((permission) => permission !== 'reporting.export')
    renderPage(<OversightReportsPage />)
    expect(tabs()).toEqual(['Dashboard', 'Exports'])
  })

  it('refuses each page without its permission', () => {
    auth.perms = []
    renderPage(
      <>
        <OversightOverviewPage />
        <OversightProgrammesPage />
        <OversightBeneficiariesPage />
        <OversightServiceDeliveryPage />
        <OversightReportsPage />
      </>,
    )
    expect(screen.getAllByText(/do not have/i)).toHaveLength(5)
    expect(dashboardApi.get).not.toHaveBeenCalled()
  })
})
