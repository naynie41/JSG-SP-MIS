import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { LoadError, Loading, NoAccess, Panel } from '@/components/Console'
import { Checkbox } from '@/components/Field/Checkbox'
import { Icon } from '@/components/Icon/Icon'
import { useAccessRoles, usePermissionMatrix, useUpdateRolePermissions } from '@/features/access/hooks'
import type { MatrixPermission, MatrixRole, PermissionMatrix } from '@/features/access/types'
import { useUsers } from '@/features/users/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { groupBy } from '@/lib/utils/groupBy'
import { plural, sentence } from '@/lib/utils/text'
import styles from '@/features/console/console.module.css'

/** Module keys whose humanised form would not say what the permissions cover. */
const MODULE_LABELS: Record<string, string> = {
  activity: 'Activities',
  beneficiary: 'Beneficiaries',
  benefit: 'Benefits',
  'cross-mda': 'All-MDA access',
  dashboard: 'Dashboards',
  'double-dipping': 'Double benefit rules',
  enrollment: 'Enrolment',
  export: 'Personal data export',
  grievance: 'Grievances',
  'grievance-sla': 'Grievance deadlines',
  household: 'Households',
  library: 'Resource library',
  matching: 'Matching rules',
  mda: 'MDAs',
  'mda-access': 'Data-sharing grants',
  permission: 'Permissions',
  programme: 'Programmes',
  referral: 'Referrals',
  'referral-sla': 'Referral deadlines',
  reporting: 'Reports',
  role: 'Roles',
  sync: 'Integrations',
  user: 'Users',
}

/**
 * Who may do what: pick a role, tick its permissions.
 *
 * It edits the same role-to-permission mapping authorization reads, so a saved change is
 * in force at once. Both locks come from the server with the matrix and are enforced
 * there too: the System Administrator holds everything and cannot be edited, and a
 * permission marked `role_grantable: false` is never bundled into a role.
 */
export function AdminRolesPanel() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('permission.view')
  const matrix = usePermissionMatrix(canView)
  const [roleKey, setRoleKey] = useState('')

  if (!canView) return <NoAccess>You do not have permission to view roles.</NoAccess>
  if (matrix.isLoading) return <Loading label="Loading roles" />
  if (!matrix.data) return <LoadError what="roles" onRetry={() => void matrix.refetch()} />

  const { roles, permissions } = matrix.data
  const role = roles.find((entry) => entry.key === roleKey) ?? roles.find((entry) => entry.editable) ?? roles[0]

  return (
    <div className={styles.duo}>
      <RoleList roles={roles} selected={role.key} onSelect={setRoleKey} />
      {/* Remounted per role and per saved version, so a draft never outlives its role. */}
      <RoleEditor
        key={`${role.key}:${role.permissions.join()}`}
        role={role}
        permissions={permissions}
        canEdit={hasPermission('role.edit')}
      />
    </div>
  )
}

function RoleList({
  roles,
  selected,
  onSelect,
}: {
  roles: PermissionMatrix['roles']
  selected: string
  onSelect: (key: string) => void
}) {
  const { hasPermission } = useAuth()
  const users = useUsers(hasPermission('user.view'))
  const details = useAccessRoles(hasPermission('role.view'))

  return (
    <div className={styles.pick} role="group" aria-label="Roles">
      {roles.map((role) => (
        <button key={role.key} type="button" aria-pressed={role.key === selected} onClick={() => onSelect(role.key)}>
          <span>
            {role.name}
            {users.data && (
              <small>{plural(users.data.filter((user) => user.role?.key === role.key).length, 'user')}</small>
            )}
          </span>
          {details.data?.find((entry) => entry.key === role.key)?.requires_mfa && (
            <Icon icon={ShieldCheck} size={18} label="Two-factor required" />
          )}
        </button>
      ))}
    </div>
  )
}

function RoleEditor({
  role,
  permissions,
  canEdit,
}: {
  role: MatrixRole
  permissions: MatrixPermission[]
  canEdit: boolean
}) {
  const update = useUpdateRolePermissions()
  const [held, setHeld] = useState(() => new Set(role.permissions))

  const editable = role.editable && canEdit
  const dirty = held.size !== role.permissions.length || role.permissions.some((key) => !held.has(key))
  const modules = groupBy(permissions, (permission) => permission.module)

  function toggle(key: string) {
    const next = new Set(held)
    if (!next.delete(key)) next.add(key)
    setHeld(next)
  }

  return (
    <Panel title={role.name} aside={role.editable ? plural(held.size, 'permission') : 'All permissions, locked'}>
      <div className={styles.permissions}>
        {[...modules].map(([module, entries]) => (
          <fieldset key={module}>
            <legend>{MODULE_LABELS[module] ?? sentence(module)}</legend>
            <div>
              {entries.map((permission) => (
                <span key={permission.key} className={styles.permission}>
                  <Checkbox
                    label={permission.action_label}
                    title={permission.description ?? permission.key}
                    checked={permission.role_grantable && (!role.editable || held.has(permission.key))}
                    disabled={!editable || !permission.role_grantable}
                    onChange={() => toggle(permission.key)}
                  />
                  {!permission.role_grantable && <small className={styles.note}>Never given to a role</small>}
                  {permission.role_grantable && permission.sensitive && role.editable && held.has(permission.key) && (
                    <Badge variant="warning">DPO sign-off</Badge>
                  )}
                </span>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      {editable && (
        <div className={styles.save}>
          <Button
            disabled={!dirty}
            loading={update.isPending}
            onClick={() => update.mutate({ roleId: role.id, permissions: [...held] })}
          >
            Save changes
          </Button>
          <Button variant="tertiary" disabled={!dirty} onClick={() => setHeld(new Set(role.permissions))}>
            Discard
          </Button>
        </div>
      )}
    </Panel>
  )
}
