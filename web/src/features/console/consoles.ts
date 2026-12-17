/**
 * The console each role works in. A role missing here has none and lands on its settings.
 * Which pages it holds, and what they show, is decided by permission and by the server.
 */
const CONSOLES: Record<string, string> = {
  system_administrator: '/admin',
  mda_admin: '/mda',
  sp_coordination: '/oversight',
  mne_officer: '/oversight',
  executive: '/executive',
  development_partner: '/partner',
}

type RoleKey = string | null | undefined

export function consoleBase(roleKey: RoleKey): string | undefined {
  return CONSOLES[roleKey ?? '']
}

/** The first page a role sees after signing in. */
export function homeOf(roleKey: RoleKey): string {
  return consoleBase(roleKey) ?? '/settings'
}

/** The page each shared record is opened from, named as the MDA and oversight consoles name it. */
const PAGE_OF_RECORD: Record<string, string> = {
  programmes: 'programmes',
  activities: 'programmes',
  beneficiaries: 'beneficiaries',
  households: 'beneficiaries',
  imports: 'beneficiaries',
  benefits: 'service-delivery',
  referrals: 'service-delivery',
  grievances: 'service-delivery',
}

/** The same pages where a console names them differently. */
const ADMIN_PAGES: Record<string, string | undefined> = { programmes: 'catalog', beneficiaries: 'registry' }

/**
 * A console page by its shared name: `/mda/programmes` for an MDA, `/admin/catalog` for the
 * administrator. Undefined where the role's console has no such page.
 */
export function consolePage(roleKey: RoleKey, page: string): string | undefined {
  const base = consoleBase(roleKey)
  if (base === '/mda' || base === '/oversight') return `${base}/${page}`
  const named = base === '/admin' ? ADMIN_PAGES[page] : undefined
  return named && `${base}/${named}`
}

/**
 * The console page an address belongs to, so a person's record opened from Beneficiaries
 * keeps that rail item lit and its name in the top bar. Undefined outside the console.
 */
export function consoleSection(roleKey: RoleKey, pathname: string): string | undefined {
  const base = consoleBase(roleKey)
  const [root, page] = pathname.split('/').filter(Boolean)
  if (base && `/${root}` === base) return page ? `${base}/${page}` : base
  const record = PAGE_OF_RECORD[root]
  return record && consolePage(roleKey, record)
}
