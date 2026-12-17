import { BASE, buildModel } from './model'
import { SuiteLayout } from './SuiteLayout'

/** For the Governor, Commissioners and Permanent Secretaries: the whole state. */
export function ExecutiveLayout() {
  return (
    <SuiteLayout
      roles={['executive']}
      denied="This view is for state executives"
      base={BASE}
      map={`${BASE}/coverage`}
      measures={['supported', 'registered', 'value']}
      read={buildModel}
    />
  )
}
