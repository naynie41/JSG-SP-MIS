import { NoAccess, Page } from '@/components/Console'
import { PersonCheck } from '@/features/registry/PersonCheck'
import { PeoplePanel } from '@/features/registry/PeoplePanel'
import { UploadsPanel } from '@/features/registry/UploadsPanel'
import { DuplicateProgress } from '@/features/reports/DuplicateProgress'
import { useAuth } from '@/lib/auth/AuthProvider'

/** Everyone registered by any agency, read only: each record is corrected by its owner (Decisions §8). */
export function OversightBeneficiariesPage() {
  const { hasPermission } = useAuth()
  if (!hasPermission('beneficiary.view')) return <NoAccess>You do not have permission to view beneficiaries</NoAccess>

  return (
    <Page
      label="Beneficiaries"
      tabs={[
        { id: 'people', label: 'People', content: <PeoplePanel /> },
        { id: 'imports', label: 'Uploads', content: <UploadsPanel /> },
        ...(hasPermission('reporting.view')
          ? [
              {
                id: 'duplicates',
                label: 'Duplicates',
                content: <DuplicateProgress canExport={hasPermission('reporting.export')} />,
              },
            ]
          : []),
        ...(hasPermission('beneficiary-lookup.view')
          ? [{ id: 'check', label: 'Check a person', content: <PersonCheck /> }]
          : []),
      ]}
    />
  )
}
