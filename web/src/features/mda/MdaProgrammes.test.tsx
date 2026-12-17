import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MdaProgrammesPage } from './MdaProgrammesPage'
import { ProgrammeDetailPage } from '@/features/programmes/ProgrammeDetailPage'
import { programmeApi, activityApi } from '@/features/programmes/api'
import { dashboardApi } from '@/features/dashboard/api'

vi.mock('@/features/programmes/api', () => ({
  programmeApi: {
    list: vi.fn(),
    get: vi.fn(),
    catalog: vi.fn(),
    save: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
    submit: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
    budget: vi.fn(),
  },
  activityApi: {
    list: vi.fn(),
    listForProgramme: vi.fn(),
    get: vi.fn(),
    save: vi.fn(),
    archive: vi.fn(),
    budget: vi.fn(),
    previewImport: vi.fn(),
  },
}))
vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { get: vi.fn(), opsMetrics: vi.fn(), export: vi.fn() } }))

const perms = { value: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { name: 'Amina', role: { key: 'mda_admin', name: 'MDA Admin' }, mda: { id: 'm1', name: 'Ministry of Health' } },
    hasPermission: (p: string) => perms.value.includes(p),
  }),
}))

const listProgrammes = programmeApi.list as Mock
const getDashboard = dashboardApi.get as Mock
const getProgramme = programmeApi.get as Mock
const listForProgramme = activityApi.listForProgramme as Mock

const PROGRAMME = {
  id: 'p1',
  name: 'Conditional Cash Transfer',
  objective: 'Reduce extreme poverty',
  type: 'individual',
  benefit_category: 'cash_transfer',
  eligibility: [],
  enforce_eligibility: false,
  status: 'active',
  approval_status: 'approved',
  is_central: true,
  activities_count: 2,
  created_by: null,
  created_at: null,
  updated_at: null,
}

/** A programme this MDA created for itself, still waiting on the decision (§10). */
const MINE_PENDING = {
  ...PROGRAMME,
  id: 'p2',
  name: 'Maternal Cash Support',
  approval_status: 'pending',
  is_central: false,
  owner_mda: { id: 'm1', name: 'Ministry of Health' },
  owner_mda_id: 'm1',
  activities_count: 0,
}

const MINE_SENT_BACK = {
  ...MINE_PENDING,
  id: 'p3',
  name: 'Widows Support',
  approval_status: 'rejected',
  decision_note: 'Name it after the benefit, not the office.',
}

const ACTIVITIES = [
  {
    id: 'a1', programme_id: 'p1', owner_mda_id: 'm1', involves_beneficiaries: true,
    name: 'CCT Dutse Q1', description: null, target_beneficiaries: 500,
    locations: [{ lga_id: 'lga-1', lga_code: 'dutse', lga_name: 'Dutse', whole_lga: true, wards: [] }], location_description: null, schedule: null,
    starts_on: '2026-01-01', ends_on: '2026-03-31',
    budget_amount: 250000000, funding_source: 'state_budget', status: 'active',
    created_by: null, created_at: null, updated_at: null,
  },
  {
    id: 'a2', programme_id: 'p1', owner_mda_id: 'm1', involves_beneficiaries: false,
    name: 'CCT staff training', description: null, target_beneficiaries: null,
    locations: [{ lga_id: 'lga-2', lga_code: 'hadejia', lga_name: 'Hadejia', whole_lga: true, wards: [] }], location_description: null, schedule: null,
    starts_on: null, ends_on: null,
    budget_amount: 50000000, funding_source: 'donor', status: 'planned',
    created_by: null, created_at: null, updated_at: null,
  },
]

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/mda/programmes" element={<MdaProgrammesPage />} />
            <Route path="/mda/programmes/:id" element={<ProgrammeDetailPage />} />
            <Route path="/activities/:id" element={<div>Activity detail</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('MDA console — Programmes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms.value = ['programme.view', 'activity.view', 'activity.create', 'dashboard.view', 'beneficiary.create']
    listProgrammes.mockResolvedValue({ items: [PROGRAMME], pagination: { page: 1, per_page: 100, total: 1, total_pages: 1 } })
    getProgramme.mockResolvedValue(PROGRAMME)
    getDashboard.mockResolvedValue({ metrics: {}, min_cell_size: null })
    listForProgramme.mockResolvedValue({ items: ACTIVITIES, pagination: { page: 1, per_page: 25, total: 2, total_pages: 1 } })
  })

  /* ----------------------------------------------------------- participation */

  it('asks the SERVER for this MDA’s assigned catalogue, with no participation filter', async () => {
    renderAt('/mda/programmes')
    await screen.findByText('Conditional Cash Transfer')

    // CHANGED 2026-11-05. This used to require `participating: true`, which meant
    // "programmes this MDA has activities under" — the only way to tell what an MDA
    // ran while every MDA could see all 115 catalogue entries.
    //
    // The server now returns the MDA's ASSIGNED catalogue by default, so the filter is
    // not just redundant, it is wrong: it would hide every newly assigned programme,
    // which is exactly the one an officer has come here to find an activity for.
    // Narrowing still happens server-side — filtering client-side on activities_count
    // would drop matches past page one, which is why it never did.
    expect(listProgrammes).toHaveBeenCalled()
    const params = listProgrammes.mock.calls[0]?.[0] ?? {}
    expect(params).not.toHaveProperty('participating', true)
  })

  it('shows the catalogue facts and this MDA’s activity count', async () => {
    renderAt('/mda/programmes')

    // Await the DATA, not the table — the table renders skeleton rows while loading.
    await screen.findByText('Conditional Cash Transfer')
    const table = screen.getByRole('table', { name: 'Programmes' })
    expect(within(table).getByText('Cash transfer')).toBeInTheDocument()
    expect(within(table).getByText('2')).toBeInTheDocument()
  })

  /* --------------------------------------- the MDA's own programmes (§10 rev) */

  it('never offers to edit or archive the shared catalogue', async () => {
    const user = userEvent.setup()
    renderAt('/mda/programmes')
    await screen.findByText('Conditional Cash Transfer')

    // An MDA creates programmes of its own but never touches a central entry. The
    // controls must be absent, not merely disabled.
    await user.click(screen.getByRole('button', { name: 'Actions for Conditional Cash Transfer' }))
    expect(screen.getByRole('menuitem', { name: 'Open' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /edit/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /archive/i })).not.toBeInTheDocument()
  })

  it('offers no way to create a programme without the permission', async () => {
    perms.value = ['programme.view']
    renderAt('/mda/programmes')
    await screen.findByText('Conditional Cash Transfer')

    expect(screen.queryByRole('button', { name: /new programme/i })).not.toBeInTheDocument()
  })

  it('creates a programme of its own, and says it goes for approval', async () => {
    const user = userEvent.setup()
    perms.value = [...perms.value, 'programme.create']
    renderAt('/mda/programmes')
    await screen.findByText('Conditional Cash Transfer')

    await user.click(screen.getByRole('button', { name: /new programme/i }))

    // The form must say what happens next: an MDA that expects to start delivering
    // immediately would otherwise find the activity form refusing its programme.
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Only your MDA will see it/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/once the System Administrator approves it/i)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /send for approval/i })).toBeInTheDocument()
  })

  it('shows a submission as waiting, not as its delivery status', async () => {
    listProgrammes.mockResolvedValue({
      items: [PROGRAMME, MINE_PENDING],
      pagination: { page: 1, per_page: 100, total: 2, total_pages: 1 },
    })
    renderAt('/mda/programmes')
    await screen.findByText('Maternal Cash Support')

    const row = screen.getByRole('row', { name: /Maternal Cash Support/i })
    // It is "active" in the lifecycle sense and still cannot be used — the badge
    // reads the decision, which is the part that matters.
    expect(within(row).getByText('Waiting for approval')).toBeInTheDocument()
    expect(within(row).getByText('Your MDA')).toBeInTheDocument()
  })

  it('offers no new activity inside a programme still waiting for approval', async () => {
    getProgramme.mockResolvedValue(MINE_PENDING)
    listForProgramme.mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } })
    renderAt('/mda/programmes/p2')

    await screen.findByRole('heading', { name: 'Maternal Cash Support' })
    // The server refuses an activity under an unapproved programme, so a button here
    // could only produce a validation error.
    expect(screen.queryByRole('button', { name: /new activity/i })).not.toBeInTheDocument()
    expect(screen.getByText(/once the System Administrator approves/i)).toBeInTheDocument()
  })

  it('offers a sent-back programme back to the System Administrator', async () => {
    const user = userEvent.setup()
    perms.value = [...perms.value, 'programme.create']
    listProgrammes.mockResolvedValue({
      items: [MINE_SENT_BACK],
      pagination: { page: 1, per_page: 100, total: 1, total_pages: 1 },
    })
    ;(programmeApi.submit as Mock).mockResolvedValue({ ...MINE_SENT_BACK, approval_status: 'pending' })
    renderAt('/mda/programmes')
    await screen.findByText('Widows Support')

    expect(screen.getByText('Sent back')).toBeInTheDocument()
    expect(screen.getByText(/Name it after the benefit, not the office/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /send again/i }))
    await waitFor(() => expect(programmeApi.submit).toHaveBeenCalledWith('p3'))
  })

  it('shows only activities without programme.view, and refuses with neither', async () => {
    perms.value = ['activity.view']
    const view = renderAt('/mda/programmes')
    expect(await screen.findByRole('tab', { name: 'Activities' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Programmes' })).not.toBeInTheDocument()
    view.unmount()

    perms.value = []
    renderAt('/mda/programmes')
    expect(await screen.findByText(/do not have permission to view programmes/i)).toBeInTheDocument()
    expect(listProgrammes).not.toHaveBeenCalled()
  })

  /* ------------------------------------------------------- inside a programme */

  it('lists this MDA’s activities with dates, place, target, budget and status', async () => {
    renderAt('/mda/programmes/p1')

    await screen.findByText('CCT Dutse Q1')
    expect(listForProgramme).toHaveBeenCalledWith('p1')

    const row = screen.getByRole('row', { name: /CCT Dutse Q1/i })

    // Locale-independent, and it pins the timezone bug: a date-only 2026-01-01 parsed
    // as UTC then rendered locally shows 31 Dec 2025 for anyone behind UTC.
    const timelineCell = within(row).getByText(/2026/)
    expect(timelineCell.textContent).toMatch(/Jan/)
    expect(timelineCell.textContent).toMatch(/Mar/)
    expect(timelineCell.textContent).not.toMatch(/Dec|2025/)

    expect(within(row).getByText('500')).toBeInTheDocument()
    expect(within(row).getByText('₦2,500,000.00')).toBeInTheDocument()
    // Title-cased like every neighbouring cell — the row used to read
    // "Cash transfer · Individual · active", mixing presentation with the raw enum.
    expect(within(row).getByText('Active')).toBeInTheDocument()
    expect(within(row).getByText('Dutse')).toBeInTheDocument()
  })

  it('says so, instead of showing a zero, where an activity has no beneficiaries', async () => {
    renderAt('/mda/programmes/p1')
    await screen.findByText('CCT staff training')

    // The staff-training activity has involves_beneficiaries=false, so it has no
    // target by design — reporting 0 would read as "nobody reached".
    const row = screen.getByRole('row', { name: /CCT staff training/i })
    expect(within(row).getByText('No beneficiaries')).toBeInTheDocument()
    expect(within(row).getByText('Not set')).toBeInTheDocument()
  })

  it('shows this organisation’s progress against its own target and budget', async () => {
    getDashboard.mockResolvedValue({
      metrics: {
        programme_performance: [
          { programme_id: 'other', name: 'Other', target: 9, reached: 9, mdas: [], activities: [], budget: { allocated: 0, spent: 0 } },
          { programme_id: 'p1', name: PROGRAMME.name, target: 500, reached: 120, mdas: [], activities: [], budget: { allocated: 300000000, spent: 0 } },
        ],
      },
      min_cell_size: null,
    })
    renderAt('/mda/programmes/p1')

    const reached = (await screen.findByRole('heading', { name: 'People reached' })).closest('section')!
    expect(reached).toHaveTextContent('120')
    expect(reached).toHaveTextContent('380')
    expect(screen.getByRole('heading', { name: 'Value delivered' })).toBeInTheDocument()
  })

  /* ------------------------------------------------------- View Activity */

  it('opens the existing activity detail', async () => {
    const user = userEvent.setup()
    renderAt('/mda/programmes/p1')
    await screen.findByText('CCT Dutse Q1')

    await user.click(screen.getByRole('link', { name: 'CCT Dutse Q1' }))
    expect(await screen.findByText('Activity detail')).toBeInTheDocument()
  })

  /* ------------------------------------------------ ONE wizard, two entry points */

  it('creates an activity in-context through the EXISTING wizard, programme pinned', async () => {
    const user = userEvent.setup()
    renderAt('/mda/programmes/p1')
    await screen.findByText('CCT Dutse Q1')

    await user.click(screen.getByRole('button', { name: 'New activity' }))

    // The wizard's own conditional question (FR-REG-11) is present, which is how we
    // know this is the real wizard and not a local form.
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText(/does it register or serve people/i)).toBeInTheDocument()

    // Pinned: the catalogue picker is shown (so the officer can see WHICH programme)
    // but locked, so an in-context create can never land under the wrong one.
    expect(within(dialog).getByLabelText(/^programme/i)).toBeDisabled()
  })

  it('hides New activity without activity.create', async () => {
    perms.value = ['programme.view', 'activity.view']
    renderAt('/mda/programmes/p1')
    await screen.findByText('CCT Dutse Q1')

    expect(screen.queryByRole('button', { name: /new activity/i })).not.toBeInTheDocument()
  })

  it('does not fetch activities without activity.view', async () => {
    perms.value = ['programme.view']
    renderAt('/mda/programmes/p1')

    // The programme itself still loads; its activity list is never requested.
    await screen.findByRole('heading', { name: 'Conditional Cash Transfer' })
    await waitFor(() => expect(getProgramme).toHaveBeenCalled())
    expect(listForProgramme).not.toHaveBeenCalled()
  })
})
