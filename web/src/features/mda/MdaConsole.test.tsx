import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MdaLayout } from './MdaLayout'
import { MdaOverviewPage } from './MdaOverviewPage'
import { MdaProgrammesPage } from './MdaProgrammesPage'
import { MdaBeneficiariesPage } from './MdaBeneficiariesPage'
import { MdaReportsPage } from './MdaReportsPage'
import { MdaServiceDeliveryPage } from './MdaServiceDeliveryPage'
import { mdaApi } from './api'
import { dashboardApi } from '@/features/dashboard/api'
import { notificationApi } from '@/features/notifications/api'
import { flagApi } from '@/features/benefits/api'
import { importApi } from '@/features/registry/api'
import { navSectionsFor } from '@/app/nav'

vi.mock('./api', () => ({ mdaApi: { actionRequired: vi.fn() } }))
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { get: vi.fn(), opsMetrics: vi.fn(), export: vi.fn() },
}))
/**
 * Service Delivery is a real composed module now, not a scaffold, so landing on it
 * mounts the benefit/referral/service-request screens and their queries. Mocked here
 * so this file stays a test of the shell and the Overview rather than making network
 * calls into jsdom.
 */
vi.mock('@/features/benefits/api', () => ({
  benefitApi: {
    record: vi.fn(), verify: vi.fn(),
    list: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }),
    ledger: vi.fn(), aggregate: vi.fn().mockResolvedValue({ group_by: 'programme', groups: [], totals: { benefit_count: 0, total_value: 0, total_quantity: '0' } }),
  },
  benefitImportApi: { upload: vi.fn(), get: vi.fn(), confirm: vi.fn() },
  flagApi: { list: vi.fn().mockResolvedValue([]), review: vi.fn() },
}))
vi.mock('@/features/referrals/api', () => ({
  referralApi: {
    list: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }),
    get: vi.fn(), create: vi.fn(), act: vi.fn(),
  },
}))
vi.mock('@/features/registry/api', () => ({
  beneficiaryApi: { list: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }), get: vi.fn(), update: vi.fn(), remove: vi.fn(), lookup: vi.fn(), export: vi.fn() },
  serviceRequestApi: { create: vi.fn(), inbox: vi.fn().mockResolvedValue([]), outbox: vi.fn().mockResolvedValue([]), forActivity: vi.fn(), accept: vi.fn(), decline: vi.fn() },
  matchingApi: { config: vi.fn(), versions: vi.fn(), publish: vi.fn() },
  householdApi: { list: vi.fn(), get: vi.fn() },
  importApi: { list: vi.fn(), search: vi.fn(), duplicates: vi.fn(), get: vi.fn(), upload: vi.fn(), confirm: vi.fn(), resolveRow: vi.fn() },
  documentApi: { list: vi.fn(), upload: vi.fn(), remove: vi.fn() },
}))
vi.mock('@/features/programmes/api', () => ({
  programmeApi: { list: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }), get: vi.fn(), catalog: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }) },
  activityApi: { list: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }), listForProgramme: vi.fn(), get: vi.fn() },
  enrollmentApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
}))
vi.mock('@/features/notifications/api', () => ({
  notificationApi: {
    list: vi.fn(),
    unreadCount: vi.fn().mockResolvedValue({ unread: 0 }),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    preferences: vi.fn(),
    updatePreferences: vi.fn(),
  },
}))

const auth = { roleKey: 'mda_admin', perms: [] as string[], mda: 'Ministry of Health', mdaType: 'ministry' }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: {
      name: 'Amina',
      role: { key: auth.roleKey, name: 'MDA Admin' },
      mda: { id: 'm1', name: auth.mda, type: auth.mdaType },
    },
    hasPermission: (p: string) => auth.perms.includes(p),
  }),
}))

const actionRequired = mdaApi.actionRequired as Mock
const getDashboard = dashboardApi.get as Mock
const listNotifications = notificationApi.list as Mock
const duplicates = importApi.duplicates as Mock
const searchImports = importApi.search as Mock
const listFlags = flagApi.list as Mock

const queue = (exact: number, probable: number) => ({
  items: [],
  counts: { exact: { awaiting: exact, total: exact }, probable: { awaiting: probable, total: probable } },
  pagination: { page: 1, per_page: 1, total: exact + probable, total_pages: 1 },
})
const none = { items: [], pagination: { page: 1, per_page: 1, total: 0, total_pages: 1 } }

/** The permissions the single MDA role actually holds (RolesAndPermissionsSeeder). */
const MDA = [
  'mda.view', 'user.view', 'beneficiary.view', 'beneficiary.create', 'beneficiary.edit',
  'beneficiary.approve', 'beneficiary.export', 'beneficiary.access_request',
  'beneficiary-lookup.view', 'household.view', 'household.edit',
  'programme.view', 'activity.view', 'activity.create', 'activity.edit',
  'enrollment.view', 'enrollment.create', 'enrollment.edit',
  'benefit.view', 'benefit.create', 'benefit.approve',
  'referral.view', 'referral.create', 'referral.edit',
  'grievance.view', 'grievance.create', 'grievance.edit',
  'graduation.view', 'graduation.edit', 'dashboard.view', 'reporting.view', 'reporting.export',
]

const METRICS = {
  registry: { beneficiaries: { total: 1840, by_status: {}, by_source: {}, by_lga: {} }, households: null },
  programmes: { total: 4, active: 4, activities_total: 11, activities_active: 7 },
  duplicates: { matches_surfaced: 30, resolved_new: 10, resolved_served: 8, resolved_skipped: 5 },
  benefits: {
    disbursed: { benefit_count: 962, total_value: 0, total_quantity: '0' },
    budget: { allocated: 0, utilized_value: 0, utilized_quantity: '0', benefit_count: 0, remaining: 0, utilization_rate: null },
    by_type: [],
  },
  referrals: { total: 12, by_status: {}, completed: 5, completion_rate: 0.4, overdue: 3, avg_completion_days: 4 },
  grievances: { total: 6, by_status: {}, sla_breaches: 2, avg_resolution_days: 3 },
  coverage: [],
}

function renderAt(path = '/mda') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      {/* Service Delivery composes screens whose mutations raise toasts, so the
          provider the real app mounts at the root has to be here too. */}
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
          <Route path="/mda" element={<MdaLayout />}>
            <Route index element={<MdaOverviewPage />} />
            <Route path="programmes" element={<MdaProgrammesPage />} />
            <Route path="beneficiaries" element={<MdaBeneficiariesPage />} />
            <Route path="service-delivery" element={<MdaServiceDeliveryPage />} />
            <Route path="reports" element={<MdaReportsPage />} />
          </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('MDA console — shell + Overview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.roleKey = 'mda_admin'
    auth.perms = MDA
    auth.mda = 'Ministry of Health'
    auth.mdaType = 'ministry'
    getDashboard.mockResolvedValue({ metrics: METRICS, scope: { kind: 'mda', label: 'Ministry of Health' }, tier: 'operational', live: false, filters: {}, filter_options: {} })
    actionRequired.mockResolvedValue({ pending_referrals: 3, pending_service_requests: 2, open_grievances: 0, breached_grievances: 0, mda_id: 'm1' })
    duplicates.mockResolvedValue(queue(0, 0))
    searchImports.mockResolvedValue(none)
    listFlags.mockResolvedValue([])
    listNotifications.mockResolvedValue({ items: [], pagination: { page: 1, per_page: 20, total: 0, total_pages: 1 } })
  })

  /* --------------------------------------------------------------- access */

  it('is available to the MDA role and closed to everyone else', async () => {
    const mda = renderAt()
    expect(await screen.findByRole('heading', { name: 'People registered' })).toBeInTheDocument()
    // Unmounted between roles: leaving a previous render mounted would let one role's
    // refusal notice satisfy the next role's assertion, and the test would pass vacuously.
    mda.unmount()

    // `mda_officer` is included deliberately — it is not a role any more, so it must get
    // the same refusal as any outsider rather than the workspace it used to open.
    for (const outsider of ['executive', 'mda_officer']) {
      auth.roleKey = outsider
      const view = renderAt()

      expect(await screen.findByText(/for agency administrators/i)).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'People registered' })).not.toBeInTheDocument()
      view.unmount()
    }
  })

  /* ------------------------------------------------------------------ nav */

  it('gives the MDA role the six-module rail', () => {
    const labels = navSectionsFor('mda_admin', (p) => MDA.includes(p)).flatMap((s) => s.items.map((i) => i.label))

    expect(labels).toEqual(['Overview', 'Programmes', 'Beneficiaries', 'Service delivery', 'Duplicates', 'Reports'])
    // Settings is reached from the gear, never the rail.
    expect(labels).not.toContain('Settings')
  })

  it('drops a module the user cannot reach, without branching by role', () => {
    // Strip reporting.view — the Reports module must disappear for that user only.
    const limited = navSectionsFor('mda_admin', (p) => MDA.filter((x) => x !== 'reporting.view').includes(p))
    const labels = limited.flatMap((s) => s.items.map((i) => i.label))

    expect(labels).not.toContain('Reports')
    expect(labels).toContain('Overview')
  })

  it('does not show the MDA rail to other roles', () => {
    const exec = navSectionsFor('executive', () => true)
    expect(exec.flatMap((s) => s.items.map((i) => i.label))).not.toContain('Duplicates')

    // ...and the generic operator rail is no longer served to MDA roles.
    const mda = navSectionsFor('mda_admin', (p) => MDA.includes(p))
    expect(mda.flatMap((s) => s.items.map((i) => i.to))).not.toContain('/registry')
  })

  /* ------------------------------------------------------------------ KPIs */

  it('leads with the figures of the same dashboard query the Reports page reads', async () => {
    renderAt()
    expect(await screen.findByText('1,840')).toBeInTheDocument() // net-unique beneficiaries

    // ACTIVE programmes and activities: what is running now, not lifetime totals.
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText('962')).toBeInTheDocument()
    expect(getDashboard).toHaveBeenCalled()
  })

  it('links to the full report only for someone who may open it', async () => {
    const view = renderAt()
    expect(await screen.findByRole('link', { name: 'Full report' })).toHaveAttribute('href', '/mda/reports')
    view.unmount()

    auth.perms = MDA.filter((p) => p !== 'reporting.view')
    renderAt()
    await screen.findByText('1,840')
    expect(screen.queryByRole('link', { name: 'Full report' })).not.toBeInTheDocument()
  })

  /* -------------------------------------------------- action-required counters */

  it('counts what is waiting from the LIVE endpoint, not the snapshot', async () => {
    renderAt()

    const requests = await screen.findByRole('link', { name: 'Answer: Requests to serve to answer' })
    expect(requests.closest('li')).toHaveTextContent(/^2/)
    // Late ones lead, and the row still says how many are waiting in all.
    const referrals = screen.getByRole('link', { name: 'Open: Overdue referrals' }).closest('li')
    expect(referrals).toHaveTextContent('3 waiting for your answer')
    expect(actionRequired).toHaveBeenCalled()
  })

  it('surfaces grievances on the Overview instead of burying them behind a tab', async () => {
    // They were two clicks deep, behind a tab that opens on Benefits — the one queue in
    // the console with a running SLA, and nothing said so.
    actionRequired.mockResolvedValue({
      pending_referrals: 0, pending_service_requests: 0,
      open_grievances: 4, breached_grievances: 2, mda_id: 'm1',
    })
    renderAt()

    const link = await screen.findByRole('link', { name: 'Open: Open grievances' })
    expect(link).toHaveAttribute('href', '/mda/service-delivery?tab=grievances')
    // Says what is LATE, not only how much there is.
    expect(screen.getByText('2 overdue')).toBeInTheDocument()
  })
  it('deep-links each count into the list that clears it', async () => {
    renderAt()

    expect(await screen.findByRole('link', { name: 'Open: Overdue referrals' })).toHaveAttribute(
      'href',
      '/mda/service-delivery?tab=referrals',
    )
    expect(screen.getByRole('link', { name: 'Answer: Requests to serve to answer' })).toHaveAttribute(
      'href',
      '/mda/service-delivery?tab=service-requests',
    )
  })

  it('the deep-link actually lands on the right tab', async () => {
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('link', { name: 'Answer: Requests to serve to answer' }))
    expect(await screen.findByRole('tab', { name: /^Requests to serve/, selected: true })).toBeInTheDocument()
  })

  it('says nothing is waiting only when every queue is empty', async () => {
    actionRequired.mockResolvedValue({ pending_referrals: 0, pending_service_requests: 0, open_grievances: 0, breached_grievances: 0, mda_id: 'm1' })
    getDashboard.mockResolvedValue({
      metrics: { ...METRICS, referrals: { ...METRICS.referrals, overdue: 0 } },
      scope: { kind: 'mda', label: 'Ministry of Health' }, tier: 'operational', live: false, filters: {}, filter_options: {},
    })
    renderAt()

    expect(await screen.findByText('Nothing needs attention')).toBeInTheDocument()
  })

  /* ------------------------------------------------------------- new menu */

  it('starts each kind of work from the New menu, in the existing flow', async () => {
    const user = userEvent.setup()
    auth.perms = [...MDA, 'programme.create']
    renderAt()
    await screen.findByText('1,840')

    expect(screen.getByRole('button', { name: 'Record delivery' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New' }))
    for (const name of ['Activity', 'Beneficiary upload', 'Referral', 'Request to serve', 'Programme']) {
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument()
    }

    // Lands on the list with its own form already open.
    await user.click(screen.getByRole('menuitem', { name: 'Activity' }))
    expect(await screen.findByRole('tab', { name: 'Activities', selected: true })).toBeInTheDocument()
    expect(await screen.findByRole('dialog', { name: 'New activity' })).toBeInTheDocument()
  })

  it('offers only what the user may create', async () => {
    const user = userEvent.setup()
    auth.perms = MDA.filter((p) => p !== 'benefit.create' && p !== 'activity.create')
    renderAt()
    await screen.findByText('1,840')

    expect(screen.queryByRole('button', { name: 'Record delivery' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.queryByRole('menuitem', { name: 'Activity' })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Beneficiary upload' })).toBeInTheDocument()
  })

  /* ------------------------------------------------------- what is waiting */

  it('counts duplicates, unfinished uploads and double benefits from their own lists', async () => {
    duplicates.mockResolvedValue(queue(5, 2))
    searchImports.mockResolvedValue({ ...none, pagination: { ...none.pagination, total: 2 } })
    listFlags.mockResolvedValue([{ id: 'f1' }])
    renderAt()

    const decide = await screen.findByRole('link', { name: 'Decide: Duplicates to decide' })
    expect(decide.closest('li')).toHaveTextContent(/^7/)
    // Two kinds of unfinished upload: columns to match, and rows to review.
    expect(screen.getByRole('link', { name: 'Finish: Uploads to finish' }).closest('li')).toHaveTextContent(/^4/)
    expect(screen.getByRole('link', { name: 'Check: Possible double benefit' }).closest('li')).toHaveTextContent(/^1/)
  })

  it('opens the duplicates tab that has the work in it', async () => {
    duplicates.mockResolvedValue(queue(0, 2))
    renderAt()

    expect(await screen.findByRole('link', { name: 'Decide: Duplicates to decide' })).toHaveAttribute(
      'href',
      '/mda/duplicate-resolution?tab=possible',
    )
  })

  /* ------------------------------------------------------------- permission */

  it('refuses the Overview without dashboard.view', async () => {
    auth.perms = MDA.filter((p) => p !== 'dashboard.view')
    renderAt()

    expect(await screen.findByText(/do not have access to the overview/i)).toBeInTheDocument()
    expect(getDashboard).not.toHaveBeenCalled()
    expect(actionRequired).not.toHaveBeenCalled()
  })
})
