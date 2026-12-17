import { HandCoins } from 'lucide-react'
import { BlankPanel } from '@/components/Console'
import type { DashboardResponse } from '@/features/dashboard/types'
import { SuiteLayout } from '@/features/executive/SuiteLayout'
import { BASE, buildPartnerModel, MAP } from './model'

const nothingFunded = ({ metrics }: DashboardResponse) =>
  metrics.partner_funding?.funded_activities ? null : (
    <BlankPanel icon={HandCoins} title="No funding recorded yet">
      When an agency names you as the funder of an activity, its figures appear here
    </BlankPanel>
  )

/** For a development partner (Phase 6P): only what they fund. */
export function PartnerLayout() {
  return (
    <SuiteLayout
      roles={['development_partner']}
      denied="This view is for development partners"
      base={BASE}
      map={MAP}
      measures={['supported', 'value', 'committed']}
      read={buildPartnerModel}
      blank={nothingFunded}
    />
  )
}
