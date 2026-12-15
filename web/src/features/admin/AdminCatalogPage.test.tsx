import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { AdminCatalogPage } from './AdminCatalogPage'
import { programmeApi } from '@/features/programmes/api'
import type { Programme } from '@/features/programmes/types'

// The section must COMPOSE the Phase 4 catalog module — mock the catalog api layer and
// assert the section drives it, rather than introducing a console-local catalog.
vi.mock('@/features/programmes/api', () => ({
  programmeApi: {
    list: vi.fn(),
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
    active: vi.fn(),
    submit: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
  },
}))

const perms = { value: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { role: { key: 'system_administrator' }, name: 'Admin' },
    hasPermission: (p: string) => perms.value.includes(p),
  }),
}))

const list = programmeApi.list as Mock

const programme = (over: Partial<Programme> & { id: string; name: string }): Programme => ({
  objective: null,
  type: 'individual',
  benefit_category: 'cash',
  eligibility: [],
  enforce_eligibility: false,
  status: 'active',
  approval_status: 'approved',
  activities_count: 0,
  mdas_count: 0,
  created_by: null,
  created_at: null,
  updated_at: null,
  ...over,
})

const catalog: Programme[] = [
  programme({ id: 'p1', name: 'Conditional Cash Transfer', activities_count: 3, mdas_count: 2 }),
  programme({ id: 'p2', name: 'School Feeding', type: 'household', benefit_category: 'food', activities_count: 1, mdas_count: 1 }),
  programme({ id: 'p3', name: 'Unused Programme', status: 'draft', activities_count: 0, mdas_count: 0 }),
]

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <AdminCatalogPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('Admin console: Programme catalog (composes Phase 4 / v1.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms.value = ['programme.view', 'programme.create', 'programme.edit']
    list.mockResolvedValue({
      items: catalog,
      pagination: { page: 1, per_page: 100, total: catalog.length, total_pages: 1 },
    })
  })

  /* ------------------------------------------------------------- composition */

  it('manages the catalog through the EXISTING programme module — no second catalog', async () => {
    renderPage()

    expect(await screen.findByText('Conditional Cash Transfer')).toBeInTheDocument()
    expect(list).toHaveBeenCalled()
    // Create comes from the existing catalog page, gated by programme.create.
    expect(screen.getByRole('button', { name: 'New programme' })).toBeInTheDocument()
  })

  it('shows who each programme is for, its benefit, its use and its status', async () => {
    renderPage()

    const row = await screen.findByRole('row', { name: /School Feeding/ })
    expect(within(row).getByText('Households')).toBeInTheDocument()
    expect(within(row).getByText('Food')).toBeInTheDocument()
    expect(within(row).getByText('Active')).toBeInTheDocument()

    // One global programme, run by 2 MDAs through 3 activities.
    const shared = screen.getByRole('row', { name: /Conditional Cash Transfer/ })
    expect(within(shared).getByText('2')).toBeInTheDocument()
    expect(within(shared).getByText('3')).toBeInTheDocument()
  })

  it('reads every page of the catalogue, not only the first', async () => {
    list.mockImplementation((params: { page?: number }) =>
      Promise.resolve({
        items: params.page === 2 ? [programme({ id: 'p101', name: 'The hundred-and-first' })] : catalog,
        pagination: { page: params.page ?? 1, per_page: 100, total: 101, total_pages: 2 },
      }),
    )
    renderPage()

    expect(await screen.findByText('The hundred-and-first')).toBeInTheDocument()
  })

  it('finds the programmes no MDA has taken up', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Conditional Cash Transfer')

    await user.selectOptions(screen.getByLabelText('Used or not'), 'unused')

    expect(screen.getByText('Unused Programme')).toBeInTheDocument()
    expect(screen.queryByText('School Feeding')).not.toBeInTheDocument()
  })

  it('charts how widely programmes are used', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Charts' }))

    const used = screen.getByRole('region', { name: 'Most used programmes' })
    expect(within(used).getByText('Conditional Cash Transfer')).toBeInTheDocument()
    expect(within(used).queryByText('Unused Programme')).not.toBeInTheDocument()
  })

  /* -------------------------------------------------------- permission gating */

  it('hides catalog writes from a role without programme.create', async () => {
    perms.value = ['programme.view'] // read the catalog, never write it
    renderPage()
    await screen.findByText('Conditional Cash Transfer')

    expect(screen.queryByRole('button', { name: 'New programme' })).not.toBeInTheDocument()
  })

  /* ------------------------------------------------------ approvals (§10 rev) */

  it('counts what is waiting on the Approvals tab and decides it there', async () => {
    const user = userEvent.setup()
    perms.value = [...perms.value, 'programme.approve']
    const waiting = programme({
      id: 'p9',
      name: 'Maternal Cash Support',
      approval_status: 'pending',
      is_central: false,
      owner_mda: { id: 'm1', name: 'Ministry of Health' },
      submitted_at: '2026-09-01T00:00:00Z',
    })
    // The page asks twice: the catalog list, and the pending queue.
    list.mockImplementation((params: { approval?: string }) =>
      Promise.resolve(
        params.approval === 'pending'
          ? { items: [waiting], pagination: { page: 1, per_page: 100, total: 1, total_pages: 1 } }
          : { items: catalog, pagination: { page: 1, per_page: 100, total: catalog.length, total_pages: 1 } },
      ),
    )
    ;(programmeApi.approve as Mock).mockResolvedValue({ ...waiting, approval_status: 'approved' })

    renderPage()

    // The count rides on the tab: an unopened queue stalls that MDA's whole programme.
    const tab = await screen.findByRole('tab', { name: /approvals \(1\)/i })
    await user.click(tab)

    expect(await screen.findByText('Maternal Cash Support')).toBeInTheDocument()
    expect(screen.getByText(/Ministry of Health/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /approve/i }))
    await waitFor(() => expect(programmeApi.approve).toHaveBeenCalledWith('p9', undefined))
  })

  it('refuses to send a programme back without a reason', async () => {
    const user = userEvent.setup()
    perms.value = [...perms.value, 'programme.approve']
    const waiting = programme({ id: 'p9', name: 'Maternal Cash Support', approval_status: 'pending', is_central: false })
    list.mockImplementation((params: { approval?: string }) =>
      Promise.resolve(
        params.approval === 'pending'
          ? { items: [waiting], pagination: { page: 1, per_page: 100, total: 1, total_pages: 1 } }
          : { items: catalog, pagination: { page: 1, per_page: 100, total: catalog.length, total_pages: 1 } },
      ),
    )
    ;(programmeApi.reject as Mock).mockResolvedValue({ ...waiting, approval_status: 'rejected' })

    renderPage()
    await user.click(await screen.findByRole('tab', { name: /approvals/i }))
    await user.click(await screen.findByRole('button', { name: /send back/i }))

    const dialog = await screen.findByRole('dialog')
    // The reason is the only thing the MDA has to work from, so the control stays
    // disabled until there is one.
    expect(within(dialog).getByRole('button', { name: /send back/i })).toBeDisabled()

    await user.type(within(dialog).getByLabelText(/why it is being sent back/i), 'Name it after the benefit.')
    await user.click(within(dialog).getByRole('button', { name: /send back/i }))

    await waitFor(() => expect(programmeApi.reject).toHaveBeenCalledWith('p9', 'Name it after the benefit.'))
  })

  it('blocks the catalog entirely without programme.view', async () => {
    perms.value = []
    renderPage()

    expect(await screen.findByText(/do not have permission/i)).toBeInTheDocument()
    expect(list).not.toHaveBeenCalled()
  })
})
