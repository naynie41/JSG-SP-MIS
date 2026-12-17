import { buildModel } from '@/features/executive/model'
import { SuiteLayout } from '@/features/executive/SuiteLayout'
import { OVERSIGHT_ROLES } from './roles'

/** The Agencies and Map pages, which read the same state-wide figures the executives see. */
export function OversightSuite() {
  return (
    <SuiteLayout
      roles={OVERSIGHT_ROLES}
      denied="This workspace is for SP Coordination and M&E officers"
      base="/oversight"
      map="/oversight/map"
      measures={['supported', 'registered', 'value']}
      read={buildModel}
    />
  )
}
