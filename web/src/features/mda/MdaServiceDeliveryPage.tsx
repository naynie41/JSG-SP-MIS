import { UserSearch } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { NoAccess, Page, PageActions } from '@/components/Console'
import type { PageTab } from '@/components/Console'
import { DeliveryList, DoubleBenefits } from '@/features/benefits/BenefitLedgerPage'
import { useBenefitFlags } from '@/features/benefits/hooks'
import { useStartNew } from '@/features/console/useStartNew'
import { GrievanceList } from '@/features/grievances/GrievanceDeskPage'
import { ReferralList } from '@/features/referrals/ReferralsPage'
import { ServiceRequestList } from '@/features/registry/ServiceRequestsPage'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useMdaActionRequired } from './hooks'

function RequestsPanel() {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()

  return (
    <>
      <PageActions>
        {hasPermission('beneficiary-lookup.view') && (
          <Button leftIcon={UserSearch} onClick={() => navigate('/mda/duplicate-resolution?tab=check')}>
            Find a person
          </Button>
        )}
      </PageActions>
      <ServiceRequestList />
    </>
  )
}

/**
 * What was delivered, and the work shared with other organisations around it. The counts on
 * the tabs are the same live ones the Overview shows, so the two cannot disagree.
 */
export function MdaServiceDeliveryPage() {
  const startNew = useStartNew()
  const { hasPermission } = useAuth()
  const canViewBenefits = hasPermission('benefit.view')
  const { data: actions } = useMdaActionRequired()
  const { data: flags } = useBenefitFlags({ status: 'open' }, canViewBenefits)

  const tabs: PageTab[] = [
    ...(canViewBenefits
      ? [
          { id: 'deliveries', label: 'Deliveries', content: <DeliveryList startNew={startNew} /> },
          { id: 'flags', label: 'Double benefits', count: flags?.length, content: <DoubleBenefits /> },
        ]
      : []),
    ...(hasPermission('referral.view')
      ? [
          {
            id: 'referrals',
            label: 'Referrals',
            count: actions?.pending_referrals,
            content: <ReferralList startNew={startNew} waiting={actions?.pending_referrals} />,
          },
        ]
      : []),
    ...(hasPermission('grievance.view')
      ? [{ id: 'grievances', label: 'Grievances', count: actions?.open_grievances, content: <GrievanceList /> }]
      : []),
    ...(hasPermission('beneficiary.view')
      ? [
          {
            id: 'service-requests',
            label: 'Requests to serve',
            count: actions?.pending_service_requests,
            content: <RequestsPanel />,
          },
        ]
      : []),
  ]

  if (tabs.length === 0) return <NoAccess>You do not have permission to view service delivery</NoAccess>

  return <Page label="Service delivery" tabs={tabs} />
}
