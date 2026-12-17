import { lazy } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { Spinner } from '@/components/Spinner/Spinner'
import { useAuth } from '@/lib/auth/AuthProvider'
import { consoleBase, consolePage, homeOf } from '@/features/console/consoles'
import { isMdaRole } from '@/features/mda/roles'
import { LoginPage } from '@/features/auth/LoginPage'
// Eager, like the login page: this is the public front door and the first paint for
// every anonymous visitor — a lazy chunk would put a spinner there.
import { LandingPage } from '@/features/public/LandingPage'
import { NotFoundPage } from '@/features/misc/NotFoundPage'
import { AppLayout } from './AppLayout'
import { ProtectedRoute } from './ProtectedRoute'

/*
 * Route-level code splitting.
 *
 * Every page used to be a static import, so one chunk carried the whole product:
 * opening Settings also downloaded both dashboard suites and every registry
 * screen. The shell (login, layout, guard, 404) stays eager because it is
 * needed for first paint; everything reachable by navigation is split.
 *
 * These modules use NAMED exports, so each loader maps the name onto `default`.
 * The suspense boundary lives in AppLayout, around the <Outlet/>, so the navigation
 * rail and top bar stay on screen while the next page arrives.
 */

const ChangePasswordRequiredPage = lazy(() => import('@/features/auth/ChangePasswordRequiredPage').then((m) => ({ default: m.ChangePasswordRequiredPage })))
const AdminLayout = lazy(() => import('@/features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })))
const AdminOverviewPage = lazy(() => import('@/features/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })))
const AdminAccessPage = lazy(() => import('@/features/admin/AdminAccessPage').then((m) => ({ default: m.AdminAccessPage })))
const AdminOrganizationPage = lazy(() => import('@/features/admin/AdminOrganizationPage').then((m) => ({ default: m.AdminOrganizationPage })))
const AdminCatalogPage = lazy(() => import('@/features/admin/AdminCatalogPage').then((m) => ({ default: m.AdminCatalogPage })))
const AdminRegistryPage = lazy(() => import('@/features/admin/AdminRegistryPage').then((m) => ({ default: m.AdminRegistryPage })))
const AdminMatchingPage = lazy(() => import('@/features/admin/AdminMatchingPage').then((m) => ({ default: m.AdminMatchingPage })))
const AdminIntegrationsPage = lazy(() => import('@/features/admin/AdminIntegrationsPage').then((m) => ({ default: m.AdminIntegrationsPage })))
const AdminReportsPage = lazy(() => import('@/features/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })))
const AdminSettingsPage = lazy(() => import('@/features/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })))
const LibraryAdminPage = lazy(() => import('@/features/library/LibraryAdminPage').then((m) => ({ default: m.LibraryAdminPage })))
const ResourcesPage = lazy(() => import('@/features/library/ResourcesPage').then((m) => ({ default: m.ResourcesPage })))

const MdaLayout = lazy(() => import('@/features/mda/MdaLayout').then((m) => ({ default: m.MdaLayout })))
const MdaOverviewPage = lazy(() => import('@/features/mda/MdaOverviewPage').then((m) => ({ default: m.MdaOverviewPage })))
const MdaProgrammesPage = lazy(() => import('@/features/mda/MdaProgrammesPage').then((m) => ({ default: m.MdaProgrammesPage })))
const MdaBeneficiariesPage = lazy(() => import('@/features/mda/MdaBeneficiariesPage').then((m) => ({ default: m.MdaBeneficiariesPage })))
const MdaServiceDeliveryPage = lazy(() => import('@/features/mda/MdaServiceDeliveryPage').then((m) => ({ default: m.MdaServiceDeliveryPage })))
const MdaDuplicateResolutionPage = lazy(() => import('@/features/mda/MdaDuplicateResolutionPage').then((m) => ({ default: m.MdaDuplicateResolutionPage })))
const MdaReportsPage = lazy(() => import('@/features/mda/MdaReportsPage').then((m) => ({ default: m.MdaReportsPage })))

const OversightLayout = lazy(() => import('@/features/oversight/OversightLayout').then((m) => ({ default: m.OversightLayout })))
const OversightSuite = lazy(() => import('@/features/oversight/OversightSuite').then((m) => ({ default: m.OversightSuite })))
const OversightOverviewPage = lazy(() => import('@/features/oversight/OversightOverviewPage').then((m) => ({ default: m.OversightOverviewPage })))
const OversightProgrammesPage = lazy(() => import('@/features/oversight/OversightProgrammesPage').then((m) => ({ default: m.OversightProgrammesPage })))
const OversightBeneficiariesPage = lazy(() => import('@/features/oversight/OversightBeneficiariesPage').then((m) => ({ default: m.OversightBeneficiariesPage })))
const OversightServiceDeliveryPage = lazy(() => import('@/features/oversight/OversightServiceDeliveryPage').then((m) => ({ default: m.OversightServiceDeliveryPage })))
const OversightReportsPage = lazy(() => import('@/features/oversight/OversightReportsPage').then((m) => ({ default: m.OversightReportsPage })))

const ExecutiveLayout = lazy(() => import('@/features/executive/ExecutiveLayout').then((m) => ({ default: m.ExecutiveLayout })))
const ExecutiveOverviewPage = lazy(() => import('@/features/executive/OverviewPage').then((m) => ({ default: m.OverviewPage })))
const ExecutiveProgrammesPage = lazy(() => import('@/features/executive/ProgrammesPage').then((m) => ({ default: m.ProgrammesPage })))
const ExecutiveProgrammePage = lazy(() => import('@/features/executive/ProgrammePage').then((m) => ({ default: m.ProgrammePage })))
const ExecutivePeoplePage = lazy(() => import('@/features/executive/PeoplePage').then((m) => ({ default: m.PeoplePage })))
const ExecutiveAgenciesPage = lazy(() => import('@/features/executive/AgenciesPage').then((m) => ({ default: m.AgenciesPage })))
const ExecutiveMapPage = lazy(() => import('@/features/executive/MapPage').then((m) => ({ default: m.MapPage })))

const PartnerLayout = lazy(() => import('@/features/partner/PartnerLayout').then((m) => ({ default: m.PartnerLayout })))
const PartnerOverviewPage = lazy(() => import('@/features/partner/OverviewPage').then((m) => ({ default: m.OverviewPage })))
const PartnerProgrammePage = lazy(() => import('@/features/partner/ProgrammePage').then((m) => ({ default: m.ProgrammePage })))
const PartnerPeoplePage = lazy(() => import('@/features/partner/PeoplePage').then((m) => ({ default: m.PeoplePage })))
const PartnerAgenciesPage = lazy(() => import('@/features/partner/AgenciesPage').then((m) => ({ default: m.AgenciesPage })))

const SettingsPage = lazy(() => import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const StyleguidePage = lazy(() => import('@/features/styleguide/StyleguidePage').then((m) => ({ default: m.StyleguidePage })))
const MdaListPage = lazy(() => import('@/features/mdas/MdaListPage').then((m) => ({ default: m.MdaListPage })))
const UserListPage = lazy(() => import('@/features/users/UserListPage').then((m) => ({ default: m.UserListPage })))

const BeneficiaryDetailPage = lazy(() => import('@/features/registry/BeneficiaryDetailPage').then((m) => ({ default: m.BeneficiaryDetailPage })))
const HouseholdDetailPage = lazy(() => import('@/features/registry/HouseholdDetailPage').then((m) => ({ default: m.HouseholdDetailPage })))
const ImportBatchPage = lazy(() => import('@/features/registry/ImportBatchPage').then((m) => ({ default: m.ImportBatchPage })))
const AdjudicateQueuePage = lazy(() => import('@/features/registry/AdjudicateQueuePage').then((m) => ({ default: m.AdjudicateQueuePage })))

const ProgrammeDetailPage = lazy(() => import('@/features/programmes/ProgrammeDetailPage').then((m) => ({ default: m.ProgrammeDetailPage })))
const ActivityDetailPage = lazy(() => import('@/features/programmes/ActivityDetailPage').then((m) => ({ default: m.ActivityDetailPage })))

const BulkDeliveryPage = lazy(() => import('@/features/benefits/BulkDeliveryPage').then((m) => ({ default: m.BulkDeliveryPage })))
const ReferralDetailPage = lazy(() => import('@/features/referrals/ReferralDetailPage').then((m) => ({ default: m.ReferralDetailPage })))
const GrievanceDetailPage = lazy(() => import('@/features/grievances/GrievanceDetailPage').then((m) => ({ default: m.GrievanceDetailPage })))

/** Settings had an address per console; it is one page now. The open tab is kept. */
function SettingsRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/settings${search}`} replace />
}

/** Every role signs in to its own console. The server scopes what each one holds. */
function HomeRoute() {
  const { user } = useAuth()
  return <Navigate to={homeOf(user?.role?.key)} replace />
}

/**
 * An address from before each role had its own console, still in old emails and bookmarks. It
 * opens the same list in the reader's console, or their first page where they have no such
 * list. Record pages (`/beneficiaries/:id`) are shared and keep their address.
 */
function Moved({ page, tab, mda }: { page: string; tab?: string; mda?: string }) {
  const { user } = useAuth()
  const roleKey = user?.role?.key
  if (mda && isMdaRole(roleKey)) return <Navigate to={mda} replace />
  const to = consolePage(roleKey, page)
  return <Navigate to={to ? (tab ? `${to}?tab=${tab}` : to) : homeOf(roleKey)} replace />
}

/** The old administration addresses, which only the System Administrator's console covers. */
function AdminOnly({ to }: { to: string }) {
  const { user } = useAuth()
  const roleKey = user?.role?.key
  return <Navigate to={roleKey === 'system_administrator' ? to : homeOf(roleKey)} replace />
}

/** The old coverage map. Where a console has no map page, the map is on its reports dashboard. */
const MAPS: Record<string, string> = {
  '/admin': '/admin/reports',
  '/mda': '/mda/reports',
  '/oversight': '/oversight/map',
  '/executive': '/executive/coverage',
  '/partner': '/partner/investment',
}

function MapRoute() {
  const { user } = useAuth()
  return <Navigate to={MAPS[consoleBase(user?.role?.key) ?? ''] ?? '/settings'} replace />
}

/** A programme opened from a shared address: executives and partners read it in their own suite. */
function ProgrammeRoute() {
  const { id } = useParams()
  const { user } = useAuth()
  const base = consoleBase(user?.role?.key)
  return base === '/executive' || base === '/partner' ? (
    <Navigate to={`${base}/programmes/${id}`} replace />
  ) : (
    <ProgrammeDetailPage />
  )
}

/** Keeps authenticated users away from /login. */
function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'loading') {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <Spinner size={28} />
      </div>
    )
  }
  if (status === 'authenticated') {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}

/**
 * The site root.
 *
 * Anonymous visitors get the PUBLIC landing page — a document about what JIG-SPOTS is,
 * reading nothing from the API (NDPA/NDPR: an anonymous visitor is entitled to know what
 * the system is for, not what is in it). Signed-in users are sent straight on to their
 * role dashboard, so the landing page never stands between someone and their work.
 *
 * Deliberately OUTSIDE {@link ProtectedRoute}: the landing page must not mount the
 * authenticated shell, and must not trigger a redirect to /login.
 */
function RootRoute() {
  const { status } = useAuth()
  if (status === 'loading') {
    return (
      <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <Spinner size={28} />
      </div>
    )
  }
  return status === 'authenticated' ? <Navigate to="/home" replace /> : <LandingPage />
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRoute />} />

      {/*
        PUBLIC. Not wrapped in PublicOnlyRoute — unlike /login, this page is for
        everyone: an anonymous visitor and a signed-in officer both have reason to
        open it, and bouncing an authenticated user to /home would break any link
        to a published resource shared inside government.
      */}
      <Route path="/resources" element={<ResourcesPage />} />

      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />

      {/*
        Deliberately OUTSIDE the AppLayout group. A user with a forced password
        change can call nothing but the change endpoint, so rendering the app shell
        around this page would fill it with navigation that 403s.
      */}
      <Route
        path="/change-password"
        element={
          <ProtectedRoute>
            <ChangePasswordRequiredPage />
          </ProtectedRoute>
        }
      />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/home" element={<HomeRoute />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="access" element={<AdminAccessPage />} />
          <Route path="organization" element={<AdminOrganizationPage />} />
          <Route path="catalog" element={<AdminCatalogPage />} />
          <Route path="registry" element={<AdminRegistryPage />} />
          <Route path="integrations" element={<AdminIntegrationsPage />} />
          <Route path="matching" element={<AdminMatchingPage />} />
          {/* Audit moved into Settings; the old address still opens it. */}
          <Route path="audit" element={<Navigate to="/admin/settings?tab=audit" replace />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="library" element={<LibraryAdminPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>
        <Route path="/mda" element={<MdaLayout />}>
          <Route index element={<MdaOverviewPage />} />
          <Route path="programmes" element={<MdaProgrammesPage />} />
          <Route path="programmes/:id" element={<ProgrammeDetailPage />} />
          <Route path="beneficiaries" element={<MdaBeneficiariesPage />} />
          <Route path="service-delivery" element={<MdaServiceDeliveryPage />} />
          <Route path="duplicate-resolution" element={<MdaDuplicateResolutionPage />} />
          <Route path="reports" element={<MdaReportsPage />} />
          <Route path="settings" element={<SettingsRedirect />} />
        </Route>
        <Route path="/oversight" element={<OversightLayout />}>
          <Route index element={<OversightOverviewPage />} />
          <Route path="programmes" element={<OversightProgrammesPage />} />
          <Route path="beneficiaries" element={<OversightBeneficiariesPage />} />
          <Route path="service-delivery" element={<OversightServiceDeliveryPage />} />
          <Route path="reports" element={<OversightReportsPage />} />
        </Route>
        {/* These two share one set of figures and one filter, so they sit in the suite's shell. */}
        <Route path="/oversight" element={<OversightSuite />}>
          <Route path="agencies" element={<ExecutiveAgenciesPage />} />
          <Route path="map" element={<ExecutiveMapPage />} />
        </Route>
        <Route path="/executive" element={<ExecutiveLayout />}>
          <Route index element={<ExecutiveOverviewPage />} />
          <Route path="programmes" element={<ExecutiveProgrammesPage />} />
          <Route path="programmes/:id" element={<ExecutiveProgrammePage />} />
          <Route path="registry" element={<ExecutivePeoplePage />} />
          <Route path="coordination" element={<ExecutiveAgenciesPage />} />
          <Route path="coverage" element={<ExecutiveMapPage />} />
        </Route>
        <Route path="/partner" element={<PartnerLayout />}>
          <Route index element={<PartnerOverviewPage />} />
          <Route path="programmes" element={<ExecutiveProgrammesPage />} />
          <Route path="programmes/:id" element={<PartnerProgrammePage />} />
          <Route path="registry" element={<PartnerPeoplePage />} />
          <Route path="coordination" element={<PartnerAgenciesPage />} />
          <Route path="investment" element={<ExecutiveMapPage />} />
        </Route>
        <Route path="/settings" element={<SettingsPage />} />
        {/* Addressable so notification emails can point somewhere real (FR-NOT-02). */}
        <Route path="/settings/notifications" element={<Navigate to="/settings?tab=notifications" replace />} />

        {/* Records, shared by every console that may open them. */}
        <Route path="/beneficiaries/:id" element={<BeneficiaryDetailPage />} />
        <Route path="/households/:id" element={<HouseholdDetailPage />} />
        <Route path="/imports/:id" element={<ImportBatchPage />} />
        {/* One flagged row per screen — the adjudication queue (FR-DUP-09). */}
        <Route path="/imports/:id/adjudicate" element={<AdjudicateQueuePage />} />
        <Route path="/programmes/:id" element={<ProgrammeRoute />} />
        <Route path="/activities/:id" element={<ActivityDetailPage />} />
        <Route path="/benefits/bulk" element={<BulkDeliveryPage />} />
        <Route path="/referrals/:id" element={<ReferralDetailPage />} />
        <Route path="/grievances/:id" element={<GrievanceDetailPage />} />
        <Route path="/users" element={<UserListPage />} />
        <Route path="/mdas" element={<MdaListPage />} />

        <Route path="/beneficiaries" element={<Moved page="beneficiaries" />} />
        <Route path="/registry" element={<Moved page="beneficiaries" />} />
        <Route path="/households" element={<Moved page="beneficiaries" tab="households" />} />
        <Route path="/imports" element={<Moved page="beneficiaries" tab="imports" />} />
        <Route path="/duplicate-search" element={<Moved page="beneficiaries" tab="check" mda="/mda/duplicate-resolution?tab=check" />} />
        <Route path="/programmes" element={<Moved page="programmes" />} />
        <Route path="/programmes/list" element={<Moved page="programmes" />} />
        <Route path="/activities" element={<Moved page="programmes" tab="activities" />} />
        <Route path="/coordination" element={<Moved page="service-delivery" />} />
        <Route path="/benefits/ledger" element={<Moved page="service-delivery" />} />
        <Route path="/benefits/record" element={<Moved page="service-delivery" mda="/mda/service-delivery?new=1" />} />
        <Route path="/referrals" element={<Moved page="service-delivery" tab="referrals" />} />
        <Route path="/grievances" element={<Moved page="service-delivery" tab="grievances" />} />
        <Route path="/service-requests" element={<Moved page="service-delivery" tab="service-requests" />} />
        <Route path="/gis" element={<MapRoute />} />
        <Route path="/matching" element={<AdminOnly to="/admin/matching" />} />
        <Route path="/roles" element={<AdminOnly to="/admin/access?tab=roles" />} />
        <Route path="/permissions" element={<AdminOnly to="/admin/access?tab=roles" />} />
        <Route path="/grants" element={<AdminOnly to="/admin/access?tab=grants" />} />
        <Route path="/styleguide" element={<StyleguidePage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
