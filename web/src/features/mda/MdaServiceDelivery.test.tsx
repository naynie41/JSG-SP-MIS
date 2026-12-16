import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MdaServiceDeliveryPage } from './MdaServiceDeliveryPage'
import { mdaApi } from './api'
import { benefitApi, flagApi } from '@/features/benefits/api'
import { referralApi } from '@/features/referrals/api'
import { beneficiaryApi, serviceRequestApi } from '@/features/registry/api'
import { programmeApi } from '@/features/programmes/api'
import { grievanceApi } from '@/features/grievances/api'

/*
 * Every api layer the module composes is mocked at the SOURCE module. That is what
 * makes these tests evidence of reuse: if the module ever grew its own endpoint or its
 * own copy of a table, these mocks would stop being called and the assertions below
 * would fail.
 */
const page = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 25, total: items.length, total_pages: 1 } })

vi.mock('./api', () => ({ mdaApi: { actionRequired: vi.fn() } }))
vi.mock('@/features/benefits/api', () => ({
  benefitApi: { record: vi.fn(), verify: vi.fn(), list: vi.fn(), ledger: vi.fn(), aggregate: vi.fn() },
  benefitImportApi: { upload: vi.fn(), get: vi.fn(), confirm: vi.fn() },
  flagApi: { list: vi.fn(), review: vi.fn() },
}))
vi.mock('@/features/referrals/api', () => ({
  referralApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), act: vi.fn() },
}))
vi.mock('@/features/registry/api', () => ({
  beneficiaryApi: { list: vi.fn(), get: vi.fn(), update: vi.fn(), remove: vi.fn(), lookup: vi.fn(), export: vi.fn() },
  serviceRequestApi: { create: vi.fn(), inbox: vi.fn(), outbox: vi.fn(), forActivity: vi.fn(), accept: vi.fn(), decline: vi.fn() },
  matchingApi: { config: vi.fn(), versions: vi.fn(), publish: vi.fn() },
  householdApi: { list: vi.fn(), get: vi.fn() },
  importApi: { list: vi.fn(), get: vi.fn(), upload: vi.fn(), confirm: vi.fn(), resolveRow: vi.fn() },
  documentApi: { list: vi.fn(), upload: vi.fn(), remove: vi.fn() },
}))
vi.mock('@/features/programmes/api', () => ({
  programmeApi: { list: vi.fn(), get: vi.fn(), catalog: vi.fn() },
  activityApi: { list: vi.fn(), listForProgramme: vi.fn(), get: vi.fn() },
  enrollmentApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
}))
// The Grievances tab composes the real desk, which queries on mount. Unmocked it would
// issue a real request in jsdom and settle on the network's schedule, not React's.
vi.mock('@/features/grievances/api', () => ({
  grievanceApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), assign: vi.fn(), act: vi.fn() },
}))

const auth = { perms: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { name: 'Amina', role: { key: 'mda_admin', name: 'MDA Admin' }, mda: { id: 'm1', name: 'Ministry of Health' } },
    hasPermission: (p: string) => auth.perms.includes(p),
  }),
}))

const actionRequired = mdaApi.actionRequired as Mock
const listBenefits = benefitApi.list as Mock
const aggregate = benefitApi.aggregate as Mock
const listFlags = flagApi.list as Mock
const listReferrals = referralApi.list as Mock
const inbox = serviceRequestApi.inbox as Mock
const outbox = serviceRequestApi.outbox as Mock
const accept = serviceRequestApi.accept as Mock
const listBeneficiaries = beneficiaryApi.list as Mock
const ledger = benefitApi.ledger as Mock
const listGrievances = grievanceApi.list as Mock

const OFFICER = [
  'beneficiary.view', 'beneficiary.create', 'beneficiary-lookup.view',
  'programme.view', 'activity.view', 'enrollment.view',
  'benefit.view', 'benefit.create', 'benefit.approve',
  'referral.view', 'referral.create', 'referral.edit', 'dashboard.view',
  // The seeded MDA role holds these (RolesAndPermissionsSeeder) — a grievance is a
  // complaint about this MDA's own delivery.
  'grievance.view', 'grievance.create', 'grievance.edit',
]
/** Admin = Officer + the request-to-serve decision. */
const ADMIN = [...OFFICER, 'beneficiary.approve']

const INCOMING_REFERRAL = {
  id: 'r-in-1', beneficiary_id: 'b1111111-aaaa', from_mda_id: 'm2222222-bbbb', to_mda_id: 'm1',
  beneficiary_name: 'Halima Yusuf', from_mda: { id: 'm2222222-bbbb', name: 'Ministry of Education' },
  to_mda: { id: 'm1', name: 'Ministry of Health' },
  need: 'Health service', status: 'created', notes: null, sla_due_at: null, sla_breached_at: null,
  escalation_level: 0, timeline: { created_at: null },
}
const OUTGOING_REFERRAL = { ...INCOMING_REFERRAL, id: 'r-out-1', from_mda_id: 'm1', to_mda_id: 'm3333333-cccc', from_mda: { id: 'm1', name: 'Ministry of Health' }, to_mda: { id: 'm3333333-cccc', name: 'Ministry of Agriculture' }, need: 'Nutrition support' }

const PENDING_REQUEST = {
  id: 'sr-1', beneficiary_id: 'b9999999-zzzz', beneficiary_name: 'Aisha Bello',
  from_mda_id: 'm2', to_mda_id: 'm1', from_mda: { id: 'm2', name: 'Ministry of Education' },
  owner_mda: { id: 'm1', name: 'Ministry of Health' }, activity_id: null,
  status: 'pending', reason: 'Enrolling her in a school feeding activity',
  decided_at: null, decision_reason: null, created_at: null,
}
const DECLINED_REQUEST = { ...PENDING_REQUEST, id: 'sr-2', status: 'declined', decision_reason: 'Already served', beneficiary_name: 'Musa Sani' }

const DELIVERY = {
  id: 'd1111111-aaaa', beneficiary_id: 'b1111111-aaaa', beneficiary_name: 'Aisha Bello', programme_id: 'p1',
  programme_name: 'Conditional Cash Transfer', benefit_type: 'cash', quantity: null, unit: null, lga: 'dutse',
  monetary_value: 500000, delivery_date: '2026-08-01', status: 'recorded',
}

const GRIEVANCE = {
  id: 'g1111111-aaaa', handling_mda_id: 'm1', beneficiary_id: null,
  category: 'service_quality' as const, channel: 'walk_in' as const,
  description: 'Poor treatment at the clinic', status: 'open' as const,
  assignee_user_id: null, resolution_notes: null, submitted_by: null,
  escalation_level: 0, sla_breached_at: null,
  timeline: { created_at: null, assigned_at: null, started_at: null, resolved_at: null, closed_at: null },
}

function renderAt(path = '/mda/service-delivery') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/mda/service-delivery" element={<MdaServiceDeliveryPage />} />
            <Route path="/referrals/:id" element={<div>Referral detail</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('MDA console — Service Delivery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.perms = OFFICER
    actionRequired.mockResolvedValue({ pending_referrals: 3, pending_service_requests: 2, open_grievances: 1, breached_grievances: 0, mda_id: 'm1' })
    listBenefits.mockResolvedValue(page([]))
    aggregate.mockResolvedValue({ group_by: 'programme', groups: [], totals: { benefit_count: 0, total_value: 0, total_quantity: '0' } })
    listFlags.mockResolvedValue([])
    listReferrals.mockImplementation((params: { direction?: string }) =>
      Promise.resolve(page(params?.direction === 'incoming' ? [INCOMING_REFERRAL] : [OUTGOING_REFERRAL])),
    )
    inbox.mockResolvedValue([PENDING_REQUEST, DECLINED_REQUEST])
    outbox.mockResolvedValue([])
    listBeneficiaries.mockResolvedValue(page([]))
    ledger.mockResolvedValue(page([]))
    programmeApi.list = vi.fn().mockResolvedValue(page([]))
    ;(programmeApi.catalog as Mock).mockResolvedValue(page([]))
    listGrievances.mockResolvedValue(page([GRIEVANCE]))
  })

  /* ----------------------------------------------------------- grievances */

  /**
   * The MDA role holds `grievance.view`/`create`/`edit`, but the "Grievance desk" rail
   * item was dropped when the consoles were restructured and the Coordination hub that
   * inherited it is not on the MDA rail — so the permission was granted and the feature
   * unreachable. A capability nobody can reach is the same defect as a permission
   * nothing can consume, just inverted.
   */
  it('gives the MDA a way to reach grievances', async () => {
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('tab', { name: /^Grievances/ }))

    expect(await screen.findByText('Poor treatment at the clinic')).toBeInTheDocument()
    await waitFor(() => expect(listGrievances).toHaveBeenCalled())
  })

  it('reuses the existing grievance desk rather than a second copy', async () => {
    // Composed, not rebuilt (Decisions Phase MDA): the desk keeps its own filters and
    // its log action, and reads the same endpoint the Coordination hub reads.
    const user = userEvent.setup()
    renderAt()

    await user.click(await screen.findByRole('tab', { name: /^Grievances/ }))

    expect(await screen.findByRole('button', { name: 'Log grievance' })).toBeInTheDocument()
  })

  it('is deep-linkable, like the other queues', async () => {
    renderAt('/mda/service-delivery?tab=grievances')

    expect(await screen.findByText('Poor treatment at the clinic')).toBeInTheDocument()
  })

  it('leaves the tab out without the grievance permission', async () => {
    auth.perms = OFFICER.filter((p) => p !== 'grievance.view')
    renderAt('/mda/service-delivery?tab=grievances')

    // The link falls back to the first tab rather than opening one the server would refuse.
    expect(await screen.findByRole('tab', { name: 'Deliveries', selected: true })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /^Grievances/ })).not.toBeInTheDocument()
    expect(listGrievances).not.toHaveBeenCalled()
  })

  /* --------------------------------------------------------------- structure */

  it('puts every area of delivery work on one page', async () => {
    renderAt()
    for (const name of [/^Deliveries/, /^Double benefits/, /^Referrals/, /^Grievances/, /^Requests to serve/]) {
      expect(await screen.findByRole('tab', { name })).toBeInTheDocument()
    }
  })

  /* ------------------------------------------------------------- deep-links */

  it('opens the tab the Overview counter deep-links to', async () => {
    renderAt('/mda/service-delivery?tab=service-requests')

    // Landing straight on the approvals queue rather than the default tab.
    expect(await screen.findByRole('tab', { name: /^Requests to serve/, selected: true })).toBeInTheDocument()
  })

  it('opens the referrals tab from its own deep-link', async () => {
    renderAt('/mda/service-delivery?tab=referrals')
    expect(await screen.findByRole('tab', { name: /^Referrals/, selected: true })).toBeInTheDocument()
  })

  it('falls back to Deliveries when the tab param is missing or unknown', async () => {
    renderAt('/mda/service-delivery?tab=not-a-tab')
    expect(await screen.findByRole('tab', { name: 'Deliveries', selected: true })).toBeInTheDocument()
  })

  /* ------------------------------------------------------------- benefits */

  it('lists deliveries, charts them and shows possible double benefits', async () => {
    const user = userEvent.setup()
    renderAt()

    await waitFor(() => expect(listBenefits).toHaveBeenCalled())
    await user.click(await screen.findByRole('button', { name: 'Charts' }))
    await waitFor(() => expect(aggregate).toHaveBeenCalled())

    await user.click(screen.getByRole('tab', { name: 'Double benefits' }))
    expect(await screen.findByText('No possible double benefits')).toBeInTheDocument()
    expect(listFlags).toHaveBeenCalled()
  })

  it('names the person, the programme and nothing by ID', async () => {
    listBenefits.mockResolvedValue(page([DELIVERY]))
    renderAt()

    const row = await screen.findByRole('row', { name: /Aisha Bello/ })
    expect(row).toHaveTextContent('Conditional Cash Transfer')
    expect(document.body.textContent).not.toContain(DELIVERY.beneficiary_id)
  })

  it('records a delivery in the shared form', async () => {
    const user = userEvent.setup()
    renderAt()
    await user.click((await screen.findAllByRole('button', { name: 'Record delivery' }))[0])

    const dialog = await screen.findByRole('dialog', { name: 'Record delivery' })
    expect(within(dialog).getByLabelText(/^Programme/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText(/^Date delivered/)).toBeInTheDocument()
  })

  it('hides recording without benefit.create and verifying without benefit.approve', async () => {
    listBenefits.mockResolvedValue(page([DELIVERY]))
    const user = userEvent.setup()
    const view = renderAt()
    await user.click(await screen.findByRole('button', { name: 'Actions for the delivery to Aisha Bello' }))
    expect(screen.getByRole('menuitem', { name: 'Verify' })).toBeInTheDocument()
    view.unmount()

    auth.perms = OFFICER.filter((p) => p !== 'benefit.create' && p !== 'benefit.approve')
    renderAt()
    await user.click(await screen.findByRole('button', { name: 'Actions for the delivery to Aisha Bello' }))
    expect(screen.queryByRole('menuitem', { name: 'Verify' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record delivery' })).not.toBeInTheDocument()
  })

  it('leaves deliveries out without benefit.view', async () => {
    auth.perms = OFFICER.filter((p) => p !== 'benefit.view')
    renderAt()

    expect(await screen.findByRole('tab', { name: /^Referrals/, selected: true })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Deliveries' })).not.toBeInTheDocument()
    expect(listBenefits).not.toHaveBeenCalled()
  })

  it('refuses the module when none of it is permitted', async () => {
    auth.perms = ['dashboard.view']
    renderAt()
    expect(await screen.findByText(/do not have permission to view service delivery/i)).toBeInTheDocument()
  })

  /* ------------------------------------------------------------- referrals */

  it('shows referrals in both directions, each naming the other side', async () => {
    const user = userEvent.setup()
    renderAt('/mda/service-delivery?tab=referrals')

    expect(await screen.findByText('Ministry of Education')).toBeInTheDocument()
    expect(listReferrals).toHaveBeenCalledWith(expect.objectContaining({ direction: 'incoming' }))

    await user.click(screen.getByRole('button', { name: /^From you/ }))
    expect(await screen.findByText('Ministry of Agriculture')).toBeInTheDocument()
    expect(listReferrals).toHaveBeenCalledWith(expect.objectContaining({ direction: 'outgoing' }))
  })

  it('asks for an answer to received referrals only, with the live count', async () => {
    const user = userEvent.setup()
    renderAt('/mda/service-delivery?tab=referrals')

    expect(await screen.findByRole('button', { name: 'Answer the referral of Halima Yusuf' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^To you/ })).toHaveTextContent('3')
    expect(screen.getByRole('tab', { name: /^Referrals/ })).toHaveTextContent('3')

    await user.click(screen.getByRole('button', { name: /^From you/ }))
    expect(await screen.findByRole('button', { name: 'Open the referral of Halima Yusuf' })).toBeInTheDocument()
  })

  it('offers a new referral only with referral.create', async () => {
    const view = renderAt('/mda/service-delivery?tab=referrals')
    expect(await screen.findByRole('button', { name: 'New referral' })).toBeInTheDocument()
    view.unmount()

    auth.perms = OFFICER.filter((p) => p !== 'referral.create')
    renderAt('/mda/service-delivery?tab=referrals')
    await screen.findByText('Ministry of Education')
    expect(screen.queryByRole('button', { name: 'New referral' })).not.toBeInTheDocument()
  })

  it('leaves referrals out without referral.view', async () => {
    auth.perms = OFFICER.filter((p) => p !== 'referral.view')
    renderAt('/mda/service-delivery?tab=referrals')

    await screen.findByRole('tab', { name: 'Deliveries', selected: true })
    expect(screen.queryByRole('tab', { name: /^Referrals/ })).not.toBeInTheDocument()
    expect(listReferrals).not.toHaveBeenCalled()
  })

  /* ------------------------------------------------------ request-to-serve */

  it('counts requests on the tab from the endpoint the Overview uses', async () => {
    renderAt('/mda/service-delivery?tab=service-requests')

    await waitFor(() => expect(screen.getByRole('tab', { name: /^Requests to serve/ })).toHaveTextContent('2'))
    expect(await screen.findByText('Aisha Bello')).toBeInTheDocument()
    expect(inbox).toHaveBeenCalled()
  })

  it('shows no count on the tab once the queue is clear', async () => {
    actionRequired.mockResolvedValue({ pending_referrals: 0, pending_service_requests: 0, open_grievances: 0, mda_id: 'm1' })
    renderAt('/mda/service-delivery?tab=service-requests')

    await screen.findByText('Aisha Bello')
    expect(screen.getByRole('tab', { name: /^Requests to serve/ })).toHaveTextContent(/^Requests to serve$/)
  })

  it('opens on requests to answer and keeps the answered ones apart', async () => {
    const user = userEvent.setup()
    renderAt('/mda/service-delivery?tab=service-requests')

    expect(await screen.findByText('Aisha Bello')).toBeInTheDocument()
    expect(screen.queryByText('Musa Sani')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Answered' }))
    expect(await screen.findByText('Musa Sani')).toBeInTheDocument()
    expect(screen.getByText('Already served')).toBeInTheDocument()
    expect(screen.queryByText('Aisha Bello')).not.toBeInTheDocument()
  })

  it('lets an ADMIN decide a request through the existing endpoint', async () => {
    auth.perms = ADMIN
    accept.mockResolvedValue({ ...PENDING_REQUEST, status: 'accepted' })
    const user = userEvent.setup()
    renderAt('/mda/service-delivery?tab=service-requests')

    await user.click(await screen.findByRole('button', { name: 'Accept Aisha Bello' }))

    // Accepting opens the record to another agency, so it says so and asks first.
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Ministry of Education will see the full record')
    expect(dialog).toHaveTextContent('The record stays with your MDA')
    expect(accept).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Accept' }))

    await waitFor(() => expect(accept).toHaveBeenCalled())
  })

  it('does NOT offer the decision to an Officer — approving is an Admin permission', async () => {
    renderAt('/mda/service-delivery?tab=service-requests')
    await screen.findByText('Aisha Bello')

    expect(screen.queryByRole('button', { name: /^Accept/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Decline/ })).not.toBeInTheDocument()
    // …and it says why, rather than silently omitting the control.
    expect(screen.getByText('An administrator in your MDA answers these')).toBeInTheDocument()
  })

  /* ------------------------------------------------------------ wording */

  it('never calls a delivery spending', async () => {
    // A recorded benefit is programme data: this system moves no money (Decisions §8.3).
    const user = userEvent.setup()
    renderAt()
    await user.click(await screen.findByRole('button', { name: 'Charts' }))
    await screen.findByText('Value delivered')
    expect(document.body.textContent).not.toMatch(/spent|disburse|expenditure/i)
  })
})
