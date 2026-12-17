import { useState } from 'react'
import { GraduationCap, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { Clear } from '@/features/console/Overview'
import { useMdas } from '@/features/mdas/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatNaira } from '@/lib/utils/money'
import { GraduationCriteriaModal } from './GraduationCriteriaModal'
import { useGraduationCriteria } from './hooks'
import type { GraduationCriteria, GraduationRule } from './types'
import styles from '@/features/console/console.module.css'

function ruleValue({ type, threshold }: GraduationRule): string {
  if (type === 'manual') return 'An officer confirms'
  if (type === 'total_benefit_value') return formatNaira(threshold)
  return type === 'months_enrolled' ? `${threshold} months` : String(threshold)
}

function CriteriaSet({ criteria, agency }: { criteria: GraduationCriteria; agency?: string }) {
  return (
    <div>
      <p>
        <strong>{criteria.name}</strong>
        {agency && `, ${agency}`}
      </p>
      <p className={styles.note}>Someone graduates when {criteria.logic === 'all' ? 'all' : 'any'} of these are met</p>
      <ul className={styles.rows}>
        {criteria.rules.map((rule, index) => (
          <li key={index} className={styles.change}>
            <span>{rule.label ?? 'Ready to graduate'}</span>
            <strong>{ruleValue(rule)}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * When someone graduates from a programme (FR-GRD-01). Each agency sets its own for the
 * programmes it runs, so a reader with no organisation may see several.
 */
export function GraduationCriteriaCard({ programmeId }: { programmeId: string }) {
  const { hasPermission, user } = useAuth()
  const canView = hasPermission('graduation.view')
  const acrossMdas = !user?.mda
  const canEdit = hasPermission('graduation.edit') && !acrossMdas
  const { data, isLoading, refetch } = useGraduationCriteria(programmeId, canView)
  const { data: mdas } = useMdas(acrossMdas && hasPermission('mda.view'))
  const [editing, setEditing] = useState(false)

  if (!canView) return <NoAccess>You do not have permission to view graduation criteria</NoAccess>
  if (!isLoading && !data) return <LoadError what="graduation criteria" onRetry={() => void refetch()} />

  const active = data?.criteria.filter((set) => set.is_active) ?? []
  const own = active[0] ?? null

  return (
    <>
      <Panel
        title="Graduation criteria"
        aside={
          canEdit &&
          data && (
            <Button size="sm" variant="tertiary" leftIcon={own ? Pencil : Plus} onClick={() => setEditing(true)}>
              {own ? 'Edit criteria' : 'Set criteria'}
            </Button>
          )
        }
      >
        {isLoading ? (
          <Loading label="Loading graduation criteria" />
        ) : active.length === 0 ? (
          <Clear icon={GraduationCap}>No graduation criteria yet</Clear>
        ) : (
          <div className={styles.stack}>
            {active.map((set) => (
              <CriteriaSet
                key={set.id}
                criteria={set}
                agency={acrossMdas ? mdas?.find((mda) => mda.id === set.owner_mda_id)?.name : undefined}
              />
            ))}
          </div>
        )}
      </Panel>

      {/* Mounted only while open: the form reads its starting values once, and a form that
          opened blank over existing criteria would replace them on save. */}
      {editing && (
        <GraduationCriteriaModal
          key={own?.id ?? 'new'}
          open
          onClose={() => setEditing(false)}
          programmeId={programmeId}
          criteria={own}
        />
      )}
    </>
  )
}
