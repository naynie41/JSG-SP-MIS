import { useSearchParams } from 'react-router-dom'
import { NoAccess, Page } from '@/components/Console'
import type { PageTab } from '@/components/Console'
import { AdminAssignmentsPanel } from '@/features/admin/AdminAssignmentsPanel'
import { useStartNew } from '@/features/console/useStartNew'
import { ActivitiesPanel } from '@/features/programmes/ActivitiesPanel'
import { CataloguePanel } from '@/features/programmes/CataloguePanel'
import { useAuth } from '@/lib/auth/AuthProvider'

/** The state catalogue, what every agency runs under it, and who may run what (Decisions §10). */
export function OversightProgrammesPage() {
  const startNew = useStartNew()
  const [params] = useSearchParams()
  const { hasPermission } = useAuth()

  const tabs: PageTab[] = [
    ...(hasPermission('programme.view')
      ? [
          {
            id: 'programmes',
            label: 'Programmes',
            content: <CataloguePanel startNew={startNew} assignTo="/oversight/programmes?tab=assign" />,
          },
        ]
      : []),
    ...(hasPermission('activity.view')
      ? [{ id: 'activities', label: 'Activities', content: <ActivitiesPanel startNew={false} /> }]
      : []),
    ...(hasPermission('programme.edit')
      ? [
          {
            id: 'assign',
            label: 'Assign to MDAs',
            content: <AdminAssignmentsPanel startWith={params.get('mda') ?? undefined} />,
          },
        ]
      : []),
  ]

  if (tabs.length === 0) return <NoAccess>You do not have permission to view programmes</NoAccess>

  return <Page label="Programmes" tabs={tabs} />
}
