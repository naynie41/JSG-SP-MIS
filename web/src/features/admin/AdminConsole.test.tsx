import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AdminLayout } from './AdminLayout'
import { AdminOverviewPage } from './AdminOverviewPage'
import { AdminSettingsPage } from './AdminSettingsPage'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { adminApi } from './api'
import type { AdminSummary } from './types'

vi.mock('./api', () => ({
  adminApi: {
    summary: vi.fn(),
    // The audit log is a tab of Settings.
    auditLogs: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 1 } }),
    exportAuditLogs: vi.fn(),
    // Settings is the gear's destination.
    settings: vi.fn().mockResolvedValue({
      general: [{ label: 'Environment', value: 'testing', source: 'APP_ENV' }],
      security: { policy: [], mfa_roles: [] },
      registry: { identity_fields: [], non_identity_fields: [], locked: true, privacy: [], consent_purposes: [] },
      notifications: [],
    }),
    broadcast: vi.fn(),
  },
}))
// Registry figures come from the dashboard aggregation, the same query the Reports page
// uses, which is what stops the two drifting.
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: {
    opsMetrics: vi.fn(),
    export: vi.fn(),
    get: vi.fn().mockResolvedValue({
      scope: { kind: 'state_wide', label: 'State-wide', tier: 'statewide' },
      computed_at: '2026-08-20T09:30:00+01:00',
      min_cell_size: 5,
      metrics: {
        registry: { beneficiaries: { total: 15402, by_status: {}, by_source: {}, by_lga: { dutse: 9000, hadejia: 3 } }, households: { total: 4120, by_lga: {} } },
        programmes: { total: 12, active: 9, activities_total: 30, activities_active: 23 },
        duplicates: { matches_surfaced: 47, resolved_new: 0, resolved_served: 0, resolved_skipped: 0 },
        benefits: { disbursed: { benefit_count: 8800, total_value: 0, total_quantity: '0' }, budget: { allocated: 0, utilized_value: 0 }, by_type: [] },
        referrals: {},
      },
    }),
  },
}))

const authState = { roleKey: 'system_administrator' }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { role: { key: authState.roleKey }, name: 'Admin' }, hasPermission: () => true }),
}))

const summaryFn = adminApi.summary as Mock

const summary: AdminSummary = {
  generated_at: new Date().toISOString(),
  kpis: {
    users_total: 48,
    users_active: 41,
    users_suspended: 5,
    users_deactivated: 2,
    users_without_mfa: 7,
    mdas_registered: 12,
    mdas_active: 11,
    development_partners: 4,
    programmes_catalog: 9,
    activities_active: 23,
    beneficiaries_registered: 15_402,
    households_registered: 4_120,
  },
  adoption_trend: [
    { month: '2026-06', new_users: 4, total_users: 44 },
    { month: '2026-07', new_users: 4, total_users: 48 },
  ],
  registry: {
    imports_total: 30,
    imports_completed: 26,
    imports_failed: 3,
    imports_in_progress: 1,
    rows_total: 1_000,
    rows_valid: 940,
    rows_invalid: 60,
    validation_rate: 0.94,
    duplicates_surfaced: 80,
    duplicates_resolved: 65,
    duplicates_pending: 15,
    duplicate_rate: 0.08,
  },
  alerts: [
    { id: 'mfa', severity: 'warning', title: '7 active accounts have no MFA', detail: 'Review these accounts.' },
    { id: 'mdas', severity: 'info', title: '1 inactive MDA', detail: 'Inactive MDAs cannot serve beneficiaries.' },
  ],
  recent_activity: [
    { id: 'a1', action: 'user.created', entity_type: 'User', actor: 'Ada Admin', actor_mda: null, at: new Date().toISOString() },
    { id: 'a2', action: 'mda.deactivated', entity_type: 'Mda', actor: 'Ada Admin', actor_mda: 'MDA A', at: new Date().toISOString() },
  ],
}

function Destination() {
  const { pathname, search } = useLocation()
  return <div>{`at ${pathname}${search}`}</div>
}

function renderAt(path = '/admin') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverviewPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
          </Route>
          {/* Where the New menu goes. */}
          <Route path="/admin/:section" element={<Destination />} />
        </Routes>
      </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('System Administrator console', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.roleKey = 'system_administrator'
    summaryFn.mockResolvedValue(summary)
  })

  /* ------------------------------------------------------------------ gating */

  it('blocks every non-administrator role and never fetches', () => {
    for (const role of ['executive', 'sp_coordination', 'mda_admin', 'development_partner']) {
      authState.roleKey = role
      const { unmount } = renderAt()
      expect(screen.getByText(/available to System Administrators only/i)).toBeInTheDocument()
      expect(summaryFn).not.toHaveBeenCalled()
      unmount()
    }
  })

  it('opens for a System Administrator', async () => {
    renderAt()
    expect(await screen.findByRole('heading', { name: 'Total beneficiaries' })).toBeInTheDocument()
  })

  /* ----------------------------------------------------------------- figures */

  it('leads with the registry, from the same source as Reports', async () => {
    renderAt()
    const hero = await screen.findByRole('region', { name: 'Total beneficiaries' })

    expect(within(hero).getByText('15,402')).toBeInTheDocument()
    expect(within(hero).getByText('4,120')).toBeInTheDocument()
    expect(within(hero).getByText('8,800')).toBeInTheDocument()
    expect(within(hero).getByRole('link', { name: /full report/i })).toHaveAttribute('href', '/admin/reports')
  })

  it('masks an LGA with fewer people than the server’s minimum', async () => {
    renderAt()
    await screen.findByRole('heading', { name: 'Total beneficiaries' })

    expect(screen.getByRole('img', { name: 'Dutse, 9,000' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Hadejia, Under 5' })).toBeInTheDocument()
  })

  it('shows the accounts, the state of the data and what changed', async () => {
    renderAt()
    const accounts = await screen.findByRole('region', { name: 'Accounts' })
    expect(within(accounts).getByText('48')).toBeInTheDocument()
    expect(within(accounts).getByText('41 active, 5 suspended')).toBeInTheDocument()
    expect(within(accounts).getByText('12')).toBeInTheDocument()

    const quality = screen.getByRole('region', { name: 'Data quality' })
    expect(quality).toHaveTextContent('940 accepted')
    expect(quality).toHaveTextContent('15 waiting')
    expect(quality).toHaveTextContent('3 failed')

    const changes = screen.getByRole('region', { name: 'Recent changes' })
    expect(within(changes).getByText('User created')).toBeInTheDocument()
    expect(within(changes).getByText('MDA deactivated')).toBeInTheDocument()
    expect(within(changes).getByText('Ada Admin, MDA A')).toBeInTheDocument()
    expect(within(changes).getByRole('link', { name: 'Audit log' })).toHaveAttribute('href', '/admin/settings?tab=audit')
  })

  it('carries no infrastructure / system-health widgets', async () => {
    renderAt()
    await screen.findByRole('heading', { name: 'Total beneficiaries' })

    expect(screen.queryByText(/queue depth|snapshot freshness|cpu|memory|disk|uptime/i)).toBeNull()
  })

  /* --------------------------------------------------------- needs attention */

  it('sends each thing that needs attention to the page that deals with it', async () => {
    renderAt()
    const attention = await screen.findByRole('region', { name: 'Needs attention' })

    const links = within(attention).getAllByRole('link')
    expect(links.map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')])).toEqual([
      ['View: Failed imports', '/admin/registry?tab=imports'],
      ['View: Duplicates to resolve', '/admin/registry?tab=quality'],
      ['View: Accounts without two-factor sign-in', '/admin/access'],
      ['View: Suspended accounts', '/admin/access'],
      ['View: Inactive MDA', '/admin/organization'],
    ])
  })

  it('says so when nothing needs attention, nothing was imported and nothing changed', async () => {
    const registry = Object.fromEntries(Object.keys(summary.registry).map((key) => [key, 0]))
    summaryFn.mockResolvedValue({
      ...summary,
      kpis: { ...summary.kpis, users_without_mfa: 0, users_suspended: 0, mdas_active: 12 },
      registry,
      recent_activity: [],
    })
    renderAt()

    expect(await screen.findByText('Nothing needs attention')).toBeInTheDocument()
    expect(screen.getByText('No imports yet')).toBeInTheDocument()
    expect(screen.getByText('No changes yet')).toBeInTheDocument()
  })

  it('offers another try when the overview cannot be read', async () => {
    summaryFn.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup()
    renderAt()
    expect(await screen.findByText('Could not load the overview')).toBeInTheDocument()

    summaryFn.mockResolvedValue(summary)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Total beneficiaries' })).toBeInTheDocument()
  })

  /* ------------------------------------------------------------ New menu */

  it.each([
    ['User', '/admin/access?new=1'],
    ['MDA', '/admin/organization?new=1'],
    ['Development partner', '/admin/organization?tab=partners&new=1'],
    ['Programme', '/admin/catalog?new=1'],
  ])('starts a new %s in the flow that owns it', async (label, destination) => {
    const user = userEvent.setup()
    renderAt()
    await screen.findByRole('heading', { name: 'Total beneficiaries' })

    await user.click(screen.getByRole('button', { name: 'New' }))
    await user.click(await screen.findByRole('menuitem', { name: label }))

    expect(await screen.findByText(`at ${destination}`)).toBeInTheDocument()
  })

  it('opens a broadcast in Settings, where the notifier is wired', async () => {
    const user = userEvent.setup()
    renderAt()
    await screen.findByRole('heading', { name: 'Total beneficiaries' })

    await user.click(screen.getByRole('button', { name: 'Broadcast' }))
    expect(await screen.findByRole('button', { name: 'Send to all users' })).toBeInTheDocument()
  })
})
