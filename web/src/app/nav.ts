import { MDA_ROLES } from '@/features/mda/roles'
import {
  Building2,
  ClipboardList,
  DatabaseZap,
  FileBarChart,
  FolderOpen,
  GaugeCircle,
  HandHeart,
  LibraryBig,
  LifeBuoy,
  MapPinned,
  Plug,
  SlidersHorizontal,
  Split,
  UserSquare2,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { NavSection } from '@/components/SideNav/SideNav'

export interface NavConfigItem {
  label: string
  to: string
  icon: LucideIcon
  /** Permission required to see this item; omit for always-visible. */
  permission?: string
  /** Match the route exactly (NavLink `end`) — for index links like `/partner`. */
  end?: boolean
}

export interface NavConfigSection {
  /** Mono eyebrow for the group; empty string renders no eyebrow. */
  label: string
  /** Role keys allowed to see this whole section; omit for everyone. */
  roles?: string[]
  /** Role keys that should NOT see this section (takes precedence over `roles`). */
  excludeRoles?: string[]
  items: NavConfigItem[]
}

/**
 * Navigation model. Visibility is UX-only (the server is the security boundary):
 * sections are gated by role, items by the signed-in user's permissions.
 *
 * Each functional area is a single top-level link that opens a "section screen"
 * (a launcher of permission-aware cards) rather than exploding its sub-tasks into
 * the rail — this keeps the navbar clean. The sub-tasks live on the hub page.
 *
 * One deliberate exception: the **Grievance desk**. The rule above is about keeping
 * BROWSING out of the rail, and a grievance is not something you go looking for — it is
 * inbound work with an SLA already running, which is why it has escalation and breach
 * tracking at all. Anything a citizen is waiting on earns a place people cannot miss.
 * It stays on the Coordination hub as well, so neither route is a dead end.
 *
 * The console roles are the exception: an Executive's rail IS the five pages of the
 * executive briefing, a Development Partner's IS the five pages of the funding-partner
 * suite, and a System Administrator's IS the nine pages of the administration console —
 * so the generic operator section is hidden for those roles and replaced by the
 * role-specific sections below.
 */
export const NAV_CONFIG: NavConfigSection[] = [
  {
    // MDA delivery workspace — six task-based modules (Phase MDA). There is ONE MDA
    // role (FR-UAM-01), and items still gate on PERMISSION rather than on the role, so
    // re-granting a permission changes the rail without touching it.
    // Settings is NOT a nav link; it opens from the gear affordance in the top bar.
    label: '',
    roles: [...MDA_ROLES],
    items: [
      { label: 'Overview', to: '/mda', icon: GaugeCircle, permission: 'dashboard.view', end: true },
      { label: 'Programmes', to: '/mda/programmes', icon: ClipboardList, permission: 'programme.view' },
      { label: 'Beneficiaries', to: '/mda/beneficiaries', icon: UserSquare2, permission: 'beneficiary.view' },
      { label: 'Service delivery', to: '/mda/service-delivery', icon: HandHeart, permission: 'benefit.view' },
      { label: 'Duplicates', to: '/mda/duplicate-resolution', icon: Split, permission: 'beneficiary-lookup.view' },
      { label: 'Reports', to: '/mda/reports', icon: FileBarChart, permission: 'reporting.view' },
    ],
  },
  {
    label: '',
    // Every other operator role (SP Coordination, M&E) keeps the generic hub rail.
    // Console roles have their own rails below.
    excludeRoles: ['development_partner', 'executive', 'system_administrator', ...MDA_ROLES],
    items: [
      { label: 'Dashboard', to: '/', icon: GaugeCircle, end: true },
      { label: 'Programmes', to: '/programmes', icon: ClipboardList, permission: 'programme.view' },
      { label: 'Registry', to: '/registry', icon: UserSquare2, permission: 'beneficiary.view' },
      { label: 'Coordination', to: '/coordination', icon: Split, permission: 'referral.view' },
      // Promoted out of the Coordination hub. A grievance is inbound work with an SLA
      // running against it — unlike the hub's other card, it is something a person is
      // waiting on, and burying it one click deep made it easy to leave unattended.
      // It remains a card on the hub too, where it sits beside the coordination metrics.
      { label: 'Grievance desk', to: '/grievances', icon: LifeBuoy, permission: 'grievance.view' },
      { label: 'Coverage map', to: '/gis', icon: MapPinned, permission: 'dashboard.view' },
    ],
  },
  {
    // Executive briefing suite — one routed page per section (Phase 6E).
    label: '',
    roles: ['executive'],
    items: [
      { label: 'Overview', to: '/executive', icon: GaugeCircle, permission: 'dashboard.view', end: true },
      { label: 'Programmes', to: '/executive/programmes', icon: ClipboardList, permission: 'dashboard.view' },
      { label: 'Registry', to: '/executive/registry', icon: UserSquare2, permission: 'dashboard.view' },
      { label: 'Coordination', to: '/executive/coordination', icon: Split, permission: 'dashboard.view' },
      { label: 'Coverage Map', to: '/executive/coverage', icon: MapPinned, permission: 'dashboard.view' },
    ],
  },
  {
    // Development-Partner funding suite — one routed page per section (Phase 6P).
    label: '',
    roles: ['development_partner'],
    items: [
      { label: 'Overview', to: '/partner', icon: GaugeCircle, permission: 'dashboard.view', end: true },
      { label: 'Programmes & Results', to: '/partner/programmes', icon: ClipboardList, permission: 'dashboard.view' },
      { label: 'Registry', to: '/partner/registry', icon: UserSquare2, permission: 'dashboard.view' },
      { label: 'Coordination', to: '/partner/coordination', icon: Split, permission: 'dashboard.view' },
      { label: 'Investment Map', to: '/partner/investment', icon: MapPinned, permission: 'dashboard.view' },
    ],
  },
  {
    // System Administrator console — governance/administration, one routed page per
    // section (peer links, no sub-grouping). Item permissions are omitted on purpose:
    // the section is ROLE-scoped and a System Administrator implicitly holds every
    // permission — the server gates the console (role:system_administrator).
    // Settings is NOT a nav link; it opens from the gear/account affordance.
    label: '',
    roles: ['system_administrator'],
    items: [
      { label: 'Overview', to: '/admin', icon: GaugeCircle, end: true },
      { label: 'Users & access', to: '/admin/access', icon: Users },
      { label: 'Organizations', to: '/admin/organization', icon: Building2 },
      { label: 'Programme catalog', to: '/admin/catalog', icon: LibraryBig },
      { label: 'Registry', to: '/admin/registry', icon: DatabaseZap },
      { label: 'Matching rules', to: '/admin/matching', icon: SlidersHorizontal },
      { label: 'Integrations', to: '/admin/integrations', icon: Plug },
      { label: 'Reports', to: '/admin/reports', icon: FileBarChart },
      // The only console section whose output is PUBLIC, hence last and named for
      // what a visitor sees rather than for the table behind it.
      { label: 'Resource library', to: '/admin/library', icon: FolderOpen, permission: 'library.view' },
    ],
  },
]

/** Record pages shared with other roles, and the MDA console page each one is opened from. */
const MDA_SECTIONS: Record<string, string> = {
  activities: '/mda/programmes',
  beneficiaries: '/mda/beneficiaries',
  households: '/mda/beneficiaries',
  imports: '/mda/beneficiaries',
  benefits: '/mda/service-delivery',
  referrals: '/mda/service-delivery',
  grievances: '/mda/service-delivery',
}

/**
 * The MDA console page a path belongs to, so a person's record opened from Beneficiaries
 * keeps that rail item lit and its name in the top bar. Undefined outside the console.
 */
export function mdaSection(pathname: string): string | undefined {
  const [root, page] = pathname.split('/').filter(Boolean)
  return root === 'mda' ? (page ? `/mda/${page}` : '/mda') : MDA_SECTIONS[root]
}

/**
 * Resolve the nav rail for a caller: sections gated by role (+ `excludeRoles`),
 * items by permission, empty sections dropped. Pure — the AppLayout renders it and
 * it is unit-tested directly. Visibility is UX-only; the server enforces access.
 */
export function navSectionsFor(roleKey: string, hasPermission: (perm: string) => boolean): NavSection[] {
  return NAV_CONFIG.filter(
    (section) =>
      (!section.roles || section.roles.includes(roleKey)) &&
      (!section.excludeRoles || !section.excludeRoles.includes(roleKey)),
  )
    .map((section) => ({
      label: section.label,
      items: section.items
        .filter((item) => !item.permission || hasPermission(item.permission))
        .map(({ label, to, icon, end }) => ({ label, to, icon, end })),
    }))
    .filter((section) => section.items.length > 0)
}
