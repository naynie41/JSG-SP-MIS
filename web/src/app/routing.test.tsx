import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import type { Mock } from 'vitest'
import { useLocation } from 'react-router-dom'
import { App } from '@/app/App'
import { authApi } from '@/lib/api/authApi'
import { tokenStore } from '@/lib/api/tokenStore'
import { makeUser, renderWithProviders } from '@/test/harness'

vi.mock('@/lib/api/authApi', () => ({
  authApi: {
    login: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
    mfaChallenge: vi.fn(),
    mfaEnroll: vi.fn(),
    mfaVerify: vi.fn(),
  },
}))

/*
 * Stub the data every LANDING PAGE fetches on mount.
 *
 * These tests are about routing — which rail a role lands on — but landing renders a
 * real page, and those pages query on mount (`useAdminSummary`, `useDashboard`,
 * `useMdaActionRequired`, `useNotifications`). Left unmocked, each fired a real HTTP
 * request through axios in jsdom, which rejects on its own schedule; the resulting
 * loading → error re-renders raced the rail assertion and made this file fail roughly
 * one run in three under CPU contention while passing fourteen times in a row on an
 * idle machine.
 *
 * Resolving them to empty keeps the tree settling on React's clock instead of the
 * network's. What each endpoint RETURNS is asserted where it belongs — in each
 * feature's own tests — so nothing is lost by making them inert here.
 */
// NB: `vi.mock` factories are hoisted above every top-level binding, so each one builds
// its own values inline — a shared `const` up here is not initialised when they run.
vi.mock('@/features/admin/api', () => {
  const page = { items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 0 } }
  return {
    adminApi: {
      // Rejected, not `{}`: the overview shows its error state rather than reading a
      // shape the server never sends.
      summary: vi.fn().mockRejectedValue(new Error('not under test')),
      loginActivity: vi.fn().mockResolvedValue(page),
      organizations: vi.fn().mockResolvedValue({ organizations: [] }),
      registryRules: vi.fn().mockResolvedValue({ fields: [] }),
      auditLogs: vi.fn().mockResolvedValue(page),
      exportAuditLogs: vi.fn().mockResolvedValue(new Blob()),
      settings: vi.fn().mockResolvedValue({}),
      broadcastAudience: vi.fn().mockResolvedValue({ count: 0 }),
      broadcast: vi.fn().mockResolvedValue({}),
    },
  }
})

// `filterParams` is a pure helper other modules import from here, so it is kept real —
// replacing a whole module silently removes everything it also exported.
vi.mock('@/features/dashboard/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/dashboard/api')>()),
  dashboardApi: {
    get: vi.fn().mockResolvedValue({}),
    opsMetrics: vi.fn().mockResolvedValue({}),
    export: vi.fn().mockResolvedValue(new Blob()),
  },
}))

vi.mock('@/features/mda/api', () => ({
  mdaApi: { actionRequired: vi.fn().mockResolvedValue({ items: [] }) },
}))

vi.mock('@/features/notifications/api', () => ({
  notificationApi: {
    list: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, per_page: 25, total: 0, total_pages: 0 } }),
    unreadCount: vi.fn().mockResolvedValue({ count: 0 }),
    markRead: vi.fn().mockResolvedValue({}),
    markAllRead: vi.fn().mockResolvedValue({}),
    preferences: vi.fn().mockResolvedValue({}),
    updatePreferences: vi.fn().mockResolvedValue({}),
  },
}))

const me = authApi.me as Mock

/** The address the router settled on. */
function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + search}</output>
}

describe('protected routing', () => {
  /**
   * Warm the lazily-imported landing routes before asserting on any of them.
   *
   * `App` code-splits every route, so a landing redirect suspends on a module load the
   * first time each route is reached. Measured cold at the tail of a full single-threaded
   * run, that import dominated these tests' wall time; importing the modules here puts
   * them in the registry so `React.lazy` resolves from cache and the assertions are
   * bounded by React rather than by disk and transform time.
   *
   * This is a speed measure, not the correctness fix — see `expectRail`, which is what
   * actually makes the rail assertions sound.
   */
  beforeAll(async () => {
    await Promise.all([
      import('@/features/admin/AdminLayout'),
      import('@/features/admin/AdminOverviewPage'),
      import('@/features/mda/MdaLayout'),
      import('@/features/mda/MdaOverviewPage'),
      import('@/features/oversight/OversightLayout'),
      import('@/features/oversight/OversightOverviewPage'),
    ])
  })

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  /**
   * Assert a rail's contents as ONE retried snapshot.
   *
   * Landing on `/` is a redirect, i.e. a router transition, so the tree passes through
   * intermediate states before it settles. Awaiting one anchor and then querying
   * synchronously samples whatever happens to be mounted at that instant — a run caught
   * the body already emptied and failed in 94ms, nowhere near a timeout.
   *
   * Worse, that pattern makes the negative assertions worthless: `queryByRole(...)`
   * `.not.toBeInTheDocument()` passes trivially against an empty body, so an
   * unsettled tree reads as a pass. Grouping them here means the `present` links must
   * be found in the SAME snapshot the `absent` ones are missing from — the positives
   * are what prove the rail actually rendered before the absences count for anything.
   */
  async function expectRail(present: string[], absent: string[]) {
    await waitFor(() => {
      for (const name of present) expect(screen.getByRole('link', { name })).toBeInTheDocument()
      for (const name of absent) expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
    })
  }

  it('redirects unauthenticated users from a protected route to login', async () => {
    renderWithProviders(<App />, '/users')

    // Login screen is shown instead of the protected content.
    expect(await screen.findByRole('heading', { name: 'Staff sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
  })

  it('restores a session from a stored token and shows the protected page', async () => {
    tokenStore.set('tok-abc')
    me.mockResolvedValue(
      makeUser({ role: { key: 'sp_coordination', name: 'SP Coordination' }, permissions: ['dashboard.view'] }),
    )

    renderWithProviders(<App />, '/')

    expect(await screen.findByRole('link', { name: 'Overview' })).toBeInTheDocument()
    expect(me).toHaveBeenCalled()
  })

  it('sends an MDA role to its own six-module workspace', async () => {
    tokenStore.set('tok-abc')
    me.mockResolvedValue(
      makeUser({
        role: { key: 'mda_admin', name: 'MDA Admin' },
        permissions: ['dashboard.view', 'programme.view', 'beneficiary.view'],
      }),
    )

    renderWithProviders(<App />, '/')

    // Duplicates is the MDA's own page, and is hidden without its permission.
    await expectRail(['Beneficiaries', 'Overview'], ['Duplicates', 'Agencies'])
  })

  it('sends SP Coordination to the oversight console, gated by permission', async () => {
    tokenStore.set('tok-abc')
    me.mockResolvedValue(
      makeUser({
        role: { key: 'sp_coordination', name: 'SP Coordination' },
        permissions: ['dashboard.view', 'beneficiary.view', 'programme.view'],
      }),
    )

    renderWithProviders(<App />, '/')

    await expectRail(
      ['Overview', 'Programmes', 'Beneficiaries', 'Agencies', 'Map'],
      ['Service delivery', 'Reports', 'Users & access'],
    )
  })

  it('shows the administration console only to the System Administrator', async () => {
    tokenStore.set('tok-abc')
    me.mockResolvedValue(
      makeUser({
        role: { key: 'system_administrator', name: 'System Administrator' },
        permissions: ['user.view', 'mda.view', 'role.view'],
      }),
    )

    renderWithProviders(<App />, '/')

    // The rail is the console's sections, and nothing from another role's.
    await expectRail(
      ['Users & access', 'Organizations', 'Matching rules'],
      ['Beneficiaries', 'Map', 'Audit & Security'],
    )
  })

  /*
   * Addresses from before each role had its own console. They are in emails already sent, so
   * each must open the same list in the reader's console, and never a missing page.
   */
  describe('old addresses', () => {
    const ROLES = {
      mda_admin: 'mda_admin',
      coordination: 'sp_coordination',
      admin: 'system_administrator',
      executive: 'executive',
      partner: 'development_partner',
    }

    it.each([
      ['/registry', ROLES.mda_admin, '/mda/beneficiaries'],
      ['/imports', ROLES.mda_admin, '/mda/beneficiaries?tab=imports'],
      ['/imports', ROLES.coordination, '/oversight/beneficiaries?tab=imports'],
      ['/duplicate-search', ROLES.mda_admin, '/mda/duplicate-resolution?tab=check'],
      ['/duplicate-search', ROLES.coordination, '/oversight/beneficiaries?tab=check'],
      ['/programmes/list', ROLES.admin, '/admin/catalog'],
      ['/grievances', ROLES.coordination, '/oversight/service-delivery?tab=grievances'],
      ['/benefits/record', ROLES.mda_admin, '/mda/service-delivery?new=1'],
      ['/gis', ROLES.coordination, '/oversight/map'],
      ['/gis', ROLES.executive, '/executive/coverage'],
      ['/programmes/p-1', ROLES.executive, '/executive/programmes/p-1'],
      ['/programmes/p-1', ROLES.partner, '/partner/programmes/p-1'],
      ['/grants', ROLES.admin, '/admin/access?tab=grants'],
      // The administrator's console only: anyone else goes to their own first page.
      ['/grants', ROLES.coordination, '/oversight'],
      // No such list in the briefing, so the first page rather than a missing one.
      ['/referrals', ROLES.executive, '/executive'],
      ['/mda/settings?tab=notifications', ROLES.mda_admin, '/settings?tab=notifications'],
      ['/settings/notifications', ROLES.executive, '/settings?tab=notifications'],
    ])('%s opens for %s at %s', async (from, role, to) => {
      tokenStore.set('tok-abc')
      me.mockResolvedValue(makeUser({ role: { key: role, name: role } }))
      renderWithProviders(
        <>
          <App />
          <Where />
        </>,
        from,
      )

      await waitFor(() => expect(screen.getByTestId('where').textContent).toBe(to))
    })
  })

  /*
   * Forced password change (FR-UAM-06). The API refuses every route but the change
   * endpoint while this flag is set, so the SPA must send the user there instead of
   * rendering a shell whose every request 403s.
   */
  describe('forced password change', () => {
    it('sends a flagged user to the change-password page instead of their workspace', async () => {
      tokenStore.set('tok-abc')
      me.mockResolvedValue(
        makeUser({
          role: { key: 'system_administrator', name: 'System Administrator' },
          must_change_password: true,
        }),
      )

      renderWithProviders(<App />, '/')

      expect(await screen.findByText('Choose a new password')).toBeInTheDocument()
      // And the console they would normally land on is NOT rendered.
      expect(screen.queryByText('Users & access')).not.toBeInTheDocument()
    })

    it('keeps a flagged user there even when they aim at a specific page', async () => {
      tokenStore.set('tok-abc')
      me.mockResolvedValue(makeUser({ must_change_password: true }))

      renderWithProviders(<App />, '/users')

      expect(await screen.findByText('Choose a new password')).toBeInTheDocument()
    })

    it('lets an unflagged user through as normal', async () => {
      tokenStore.set('tok-abc')
      me.mockResolvedValue(
        makeUser({
          role: { key: 'sp_coordination', name: 'SP Coordination' },
          must_change_password: false,
          permissions: ['dashboard.view'],
        }),
      )

      renderWithProviders(<App />, '/')

      expect(await screen.findByRole('link', { name: 'Overview' })).toBeInTheDocument()
      expect(screen.queryByText('Choose a new password')).not.toBeInTheDocument()
    })
  })
})
