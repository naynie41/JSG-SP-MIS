import { isMdaRole } from '@/features/mda/roles'
import { useAuth } from '@/lib/auth/AuthProvider'

interface Back {
  label: string
  to: string
}

/**
 * Where a record page's back link goes. Records are shared between consoles: an MDA returns
 * to its own console, every other role to the standalone list.
 */
export function useBack(mda: Back, others: Back): Back {
  const { user } = useAuth()
  return isMdaRole(user?.role?.key) ? mda : others
}
