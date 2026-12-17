import { MDA_ROLES } from '@/features/mda/roles'
import { OVERSIGHT_ROLES } from '@/features/oversight/roles'
import {
  Building2,
  ClipboardList,
  DatabaseZap,
  FileBarChart,
  FolderOpen,
  GaugeCircle,
  HandHeart,
  LibraryBig,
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
  /** Role keys whose console this is. */
  roles: string[]
  items: NavConfigItem[]
}

/**
 * Navigation model. Visibility is UX-only (the server is the security boundary):
 * sections are gated by role, items by the signed-in user's permissions.
 *
 * Every role has its own console, and its rail is that console's pages. What a page holds is
 * reached from tabs on the page, never from the rail, so the rail stays short.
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
    // Oversight: SP Coordination and M&E follow every agency's work. The same
    // page names as the MDA workspace, over the whole state.
    label: '',
    roles: [...OVERSIGHT_ROLES],
    items: [
      { label: 'Overview', to: '/oversight', icon: GaugeCircle, permission: 'dashboard.view', end: true },
      { label: 'Programmes', to: '/oversight/programmes', icon: ClipboardList, permission: 'programme.view' },
      { label: 'Beneficiaries', to: '/oversight/beneficiaries', icon: UserSquare2, permission: 'beneficiary.view' },
      { label: 'Service delivery', to: '/oversight/service-delivery', icon: HandHeart, permission: 'benefit.view' },
      { label: 'Agencies', to: '/oversight/agencies', icon: Building2, permission: 'dashboard.view' },
      { label: 'Map', to: '/oversight/map', icon: MapPinned, permission: 'dashboard.view' },
      { label: 'Reports', to: '/oversight/reports', icon: FileBarChart, permission: 'reporting.view' },
    ],
  },
  {
    // Executive view — one routed page per subject (Phase 6E).
    label: '',
    roles: ['executive'],
    items: [
      { label: 'Overview', to: '/executive', icon: GaugeCircle, permission: 'dashboard.view', end: true },
      { label: 'Programmes', to: '/executive/programmes', icon: ClipboardList, permission: 'dashboard.view' },
      { label: 'People', to: '/executive/registry', icon: Users, permission: 'dashboard.view' },
      { label: 'Agencies', to: '/executive/coordination', icon: Building2, permission: 'dashboard.view' },
      { label: 'Map', to: '/executive/coverage', icon: MapPinned, permission: 'dashboard.view' },
    ],
  },
  {
    // Development-Partner funding suite — one routed page per section (Phase 6P).
    label: '',
    roles: ['development_partner'],
    items: [
      { label: 'Overview', to: '/partner', icon: GaugeCircle, permission: 'dashboard.view', end: true },
      { label: 'Programmes', to: '/partner/programmes', icon: ClipboardList, permission: 'dashboard.view' },
      { label: 'People', to: '/partner/registry', icon: Users, permission: 'dashboard.view' },
      { label: 'Agencies', to: '/partner/coordination', icon: Building2, permission: 'dashboard.view' },
      { label: 'Map', to: '/partner/investment', icon: MapPinned, permission: 'dashboard.view' },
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

/**
 * Resolve the nav rail for a caller: sections gated by role, items by permission,
 * empty sections dropped. Pure: the AppLayout renders it and it is unit-tested directly. Visibility is UX-only; the server enforces access.
 */
export function navSectionsFor(roleKey: string, hasPermission: (perm: string) => boolean): NavSection[] {
  return NAV_CONFIG.filter((section) => section.roles.includes(roleKey))
    .map((section) => ({
      label: section.label,
      items: section.items
        .filter((item) => !item.permission || hasPermission(item.permission))
        .map(({ label, to, icon, end }) => ({ label, to, icon, end })),
    }))
    .filter((section) => section.items.length > 0)
}
