import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { dashboardApi } from '@/features/dashboard/api'
import { activityApi, enrollmentApi, programmeApi } from './api'
import { ProgrammeDetailPage } from './ProgrammeDetailPage'

vi.mock('./api', () => ({
  programmeApi: { get: vi.fn(), list: vi.fn(), catalog: vi.fn(), archive: vi.fn() },
  activityApi: { list: vi.fn(), listForProgramme: vi.fn() },
  enrollmentApi: { listForProgramme: vi.fn(), update: vi.fn(), bulk: vi.fn() },
}))
vi.mock('@/features/dashboard/api', async (original) => ({
  ...(await original<typeof import('@/features/dashboard/api')>()),
  dashboardApi: { get: vi.fn() },
}))
vi.mock('@/features/mdas/hooks', () => ({
  useMdas: (enabled: boolean) => ({ data: enabled ? [{ id: 'm-2', name: 'Ministry of Health' }] : undefined }),
}))

const VIEW = ['programme.view', 'activity.view', 'enrollment.view', 'beneficiary.view', 'dashboard.view', 'mda.view']
const auth: { perms: string[]; role: string; mda: { id: string } | null } = { perms: VIEW, role: 'mda_admin', mda: { id: 'm-1' } }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: auth.role }, mda: auth.mda },
    hasPermission: (permission: string) => auth.perms.includes(permission),
  }),
}))

const listEnrolled = enrollmentApi.listForProgramme as Mock
const getDashboard = dashboardApi.get as Mock

const PROGRAMME = {
  id: 'p-1',
  name: 'Cash Support',
  type: 'individual',
  status: 'active',
  approval_status: 'approved',
  objective: 'Help families buy food',
  benefit_category: 'cash',
  eligibility: [],
  enforce_eligibility: false,
}

const enrolled = (over: object = {}) => ({
  id: 'e-1',
  programme_id: 'p-1',
  mda_id: 'm-2',
  beneficiary_id: 'b-1',
  household_id: null,
  subject_name: 'Aisha Bello',
  status: 'enrolled',
  enrolled_on: '2026-10-02',
  eligibility_flagged: false,
  ...over,
})

const performance = (mdas: object[], activities: object[] = []) => ({
  metrics: {
    programme_performance: [
      { programme_id: 'p-1', name: 'Cash Support', target: 200, reached: 3, mdas, activities, budget: { allocated: 9_000_000, spent: 2_000_000 } },
    ],
  },
  min_cell_size: 5,
})

function renderAt(query = '') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[`/programmes/p-1${query}`]}>
          <Routes>
            <Route path="/programmes/:id" element={<ProgrammeDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('ProgrammeDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(auth, { perms: VIEW, role: 'mda_admin', mda: { id: 'm-1' } })
    ;(programmeApi.get as Mock).mockResolvedValue(PROGRAMME)
    ;(activityApi.listForProgramme as Mock).mockResolvedValue({ items: [] })
    ;(enrollmentApi.update as Mock).mockResolvedValue(enrolled({ status: 'exited' }))
    listEnrolled.mockResolvedValue({ items: [enrolled()], pagination: { page: 1, per_page: 25, total: 60, total_pages: 3 } })
    getDashboard.mockResolvedValue(performance([{ id: 'm-1', name: 'One agency' }]))
  })

  it('names who is enrolled and asks the server for each page', async () => {
    const user = userEvent.setup()
    renderAt('?tab=enrolled')

    expect(await screen.findByRole('link', { name: 'Aisha Bello' })).toHaveAttribute('href', '/beneficiaries/b-1')
    expect(listEnrolled).toHaveBeenCalledWith('p-1', { page: 1, per_page: 25, status: '' })

    await user.click(screen.getByRole('button', { name: /next/i }))
    await waitFor(() => expect(listEnrolled).toHaveBeenCalledWith('p-1', { page: 2, per_page: 25, status: '' }))

    // A filter starts again from the first page, or it could open on one that is empty.
    await user.selectOptions(screen.getByRole('combobox', { name: /status/i }), 'graduated')
    await waitFor(() => expect(listEnrolled).toHaveBeenCalledWith('p-1', { page: 1, per_page: 25, status: 'graduated' }))
  })

  it('removes someone only after asking', async () => {
    auth.perms = [...VIEW, 'enrollment.edit']
    const user = userEvent.setup()
    renderAt('?tab=enrolled')

    await user.click(await screen.findByRole('button', { name: 'Actions for Aisha Bello' }))
    await user.click(screen.getByRole('menuitem', { name: 'Remove from programme' }))
    expect(enrollmentApi.update).not.toHaveBeenCalled()

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(enrollmentApi.update).toHaveBeenCalledWith('e-1', expect.objectContaining({ status: 'exited' })))
  })

  it('offers no enrolment or removal without those permissions', async () => {
    renderAt('?tab=enrolled')

    await screen.findByRole('link', { name: 'Aisha Bello' })
    expect(screen.queryByRole('button', { name: 'Enrol people' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Actions for/ })).not.toBeInTheDocument()
  })

  it('says which agency enrolled each person to a reader with no agency', async () => {
    Object.assign(auth, { role: 'mne_officer', mda: null })
    renderAt('?tab=enrolled')

    expect(await screen.findByRole('cell', { name: 'Ministry of Health' })).toBeInTheDocument()
  })

  it('lets SP Coordination edit the catalogue, and an MDA holding the same permission not', async () => {
    auth.perms = [...VIEW, 'programme.edit']
    const view = renderAt()
    await screen.findByRole('heading', { name: 'Cash Support' })
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    view.unmount()

    Object.assign(auth, { role: 'sp_coordination', mda: null })
    renderAt()
    expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Archive' })).toBeInTheDocument()
  })

  it('compares agencies only when more than one runs the programme', async () => {
    const view = renderAt()
    await screen.findByRole('heading', { name: 'People reached' })
    expect(screen.queryByRole('tab', { name: 'Agencies' })).not.toBeInTheDocument()
    view.unmount()

    const activity = (id: string, mda: string, target: number) => ({ activity_id: id, mda, target, budget: { allocated: 100, spent: 40 } })
    getDashboard.mockResolvedValue(
      performance([{ id: 'm-1', name: 'Women Affairs' }, { id: 'm-2', name: 'Ministry of Health' }], [
        activity('a-1', 'Women Affairs', 50),
        activity('a-2', 'Women Affairs', 70),
        activity('a-3', 'Ministry of Health', 80),
      ]),
    )
    renderAt('?tab=agencies')
    const planned = (await screen.findByRole('heading', { name: 'People each agency plans to reach' })).closest('section')!
    expect(planned).toHaveTextContent('120')
    expect(planned).toHaveTextContent('80')
  })

  it('never prints a withheld count, or the remainder that would give it away', async () => {
    renderAt()
    const reached = (await screen.findByRole('heading', { name: 'People reached' })).closest('section')!
    expect(reached).toHaveTextContent('Under 5')
    expect(reached).not.toHaveTextContent('197')
  })
})
