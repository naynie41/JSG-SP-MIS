import { useAuth } from '@/lib/auth/AuthProvider'
import { consolePage, homeOf } from './consoles'

/**
 * Where a record page's back link goes. Records are shared between consoles, so each reader
 * returns to the list in their own, or to their first page where they have no such list.
 * `tab` is the tab of that page, where its first one is not the right one.
 */
export function useBack(label: string, page: string, tab?: string): { label: string; to: string } {
  const { user } = useAuth()
  const roleKey = user?.role?.key
  const to = consolePage(roleKey, page)
  return to ? { label, to: tab ? `${to}?tab=${tab}` : to } : { label: 'Home', to: homeOf(roleKey) }
}
