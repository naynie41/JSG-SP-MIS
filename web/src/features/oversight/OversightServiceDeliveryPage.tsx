import { NoAccess, Page } from '@/components/Console'
import type { PageTab } from '@/components/Console'
import { DeliveryList, DoubleBenefits } from '@/features/benefits/DeliveryList'
import { useBenefitFlags } from '@/features/benefits/hooks'
import { GrievanceList } from '@/features/grievances/GrievanceList'
import { ReferralList } from '@/features/referrals/ReferralList'
import { useAuth } from '@/lib/auth/AuthProvider'

/**
 * What every agency delivered, and the cases moving between them. Requests to serve are left
 * out: the server only lists them to the two agencies concerned.
 */
export function OversightServiceDeliveryPage() {
  const { hasPermission } = useAuth()
  const canViewBenefits = hasPermission('benefit.view')
  const { data: flags } = useBenefitFlags({ status: 'open' }, canViewBenefits)

  const tabs: PageTab[] = [
    ...(canViewBenefits
      ? [
          { id: 'deliveries', label: 'Deliveries', content: <DeliveryList /> },
          { id: 'flags', label: 'Double benefits', count: flags?.length, content: <DoubleBenefits /> },
        ]
      : []),
    ...(hasPermission('referral.view') ? [{ id: 'referrals', label: 'Referrals', content: <ReferralList /> }] : []),
    ...(hasPermission('grievance.view') ? [{ id: 'grievances', label: 'Grievances', content: <GrievanceList /> }] : []),
  ]

  if (tabs.length === 0) return <NoAccess>You do not have permission to view service delivery</NoAccess>

  return <Page label="Service delivery" tabs={tabs} />
}
