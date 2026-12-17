import { useSearchParams } from 'react-router-dom'
import { Page } from '@/components/Console'
import { useStartNew } from '@/features/console/useStartNew'
import { CataloguePanel } from '@/features/programmes/CataloguePanel'
import { ProgrammeApprovalsPanel } from '@/features/programmes/ProgrammeApprovalsPanel'
import { useProgrammes } from '@/features/programmes/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { AdminAssignmentsPanel } from './AdminAssignmentsPanel'

/** The state programme catalogue, who may deliver what, and programmes MDAs propose. */
export function AdminCatalogPage() {
  const startNew = useStartNew()
  const [params] = useSearchParams()
  const { hasPermission } = useAuth()
  const { data: waiting } = useProgrammes({ approval: 'pending', per_page: 100 }, hasPermission('programme.approve'))
  const queue = waiting?.pagination?.total ?? waiting?.items.length ?? 0

  return (
    <Page
      label="Programme catalog"
      tabs={[
        { id: 'programmes', label: 'Programmes', content: <CataloguePanel startNew={startNew} assignTo="/admin/catalog?tab=assign" /> },
        {
          id: 'assign',
          label: 'Assign to MDAs',
          content: <AdminAssignmentsPanel startWith={params.get('mda') ?? undefined} />,
        },
        {
          id: 'approvals',
          // The count rides on the tab: an unopened queue stalls that MDA's programme.
          label: queue > 0 ? `Approvals (${queue})` : 'Approvals',
          content: <ProgrammeApprovalsPanel />,
        },
      ]}
    />
  )
}
