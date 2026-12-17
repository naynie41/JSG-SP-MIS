import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, PageActions } from '@/components/Console'
import { useAuth } from '@/lib/auth/AuthProvider'
import { ActivityFormModal } from './ActivityFormModal'
import { ActivityTable } from './ActivityTable'
import { useAllActivities, useAllProgrammes } from './hooks'

/** Every activity the reader may see, across programmes. */
export function ActivitiesPanel({ startNew }: { startNew: boolean }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('activity.create')
  const { data: programmes = [] } = useAllProgrammes(hasPermission('programme.view'))
  const { data, isLoading, error, refetch } = useAllActivities()
  const [creating, setCreating] = useState(startNew && canCreate)

  if (error) return <LoadError what="activities" onRetry={() => void refetch()} />

  const names = new Map(programmes.map((p) => [p.id, p.name]))
  const newActivity = canCreate && (
    <Button leftIcon={Plus} onClick={() => setCreating(true)}>
      New activity
    </Button>
  )

  return (
    <>
      <PageActions>{newActivity}</PageActions>
      <ActivityTable
        caption="Activities"
        activities={data?.items ?? []}
        loading={isLoading}
        programmeName={(id) => names.get(id)}
        action={newActivity}
      />
      {creating && <ActivityFormModal open onClose={() => setCreating(false)} />}
    </>
  )
}
