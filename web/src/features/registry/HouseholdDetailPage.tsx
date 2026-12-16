import { useState } from 'react'
import { Crown, History, House, Plus, Trash2, Users } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { Blank, BlankPanel, ListTable, Loading, NoAccess, Panel } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Checkbox } from '@/components/Field/Checkbox'
import { SelectField } from '@/components/Field/SelectField'
import { Menu } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { Modal } from '@/components/Modal/Modal'
import { DetailPage, Facts } from '@/features/console/Detail'
import { useBack } from '@/features/console/useBack'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { ApiError } from '@/types/api'
import { HOUSEHOLD_ROLE_OPTIONS, titleCase } from './constants'
import { useAddMember, useDesignateHead, useHousehold, useMoveMember, useRemoveMember } from './hooks'
import { PersonField } from './PersonField'
import type { Beneficiary, Household, HouseholdMembership, HouseholdRole } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

const nameOf = (member: HouseholdMembership) => member.beneficiary_name ?? 'Name not available'

/** Add someone, or move them here: their old membership closes and stays in the history. */
function AddMemberModal({ household, onClose }: { household: Household; onClose: () => void }) {
  const add = useAddMember(household.id)
  const move = useMoveMember(household.id)
  const [person, setPerson] = useState<Beneficiary | null>(null)
  const [role, setRole] = useState<HouseholdRole>('other')
  const [moving, setMoving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saving = add.isPending || move.isPending

  async function save() {
    if (!person) return setError('Choose the person')
    setError(null)
    try {
      await (moving ? move : add).mutateAsync({ beneficiary_id: person.id, role_in_household: role })
      onClose()
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'Could not add this person. Please try again')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add member"
      footer={
        <>
          <Button variant="tertiary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} loading={saving}>
            Add member
          </Button>
        </>
      }
    >
      <div className={layout.form}>
        {error && (
          <p className={layout.alert} role="alert">
            {error}
          </p>
        )}
        <PersonField label="Person" required value={person} onChange={setPerson} />
        <SelectField
          label="Role"
          options={HOUSEHOLD_ROLE_OPTIONS}
          value={role}
          onChange={(event) => setRole(event.target.value as HouseholdRole)}
        />
        <Checkbox
          label="Move them from the household they are in now"
          checked={moving}
          onChange={(event) => setMoving(event.target.checked)}
        />
      </div>
    </Modal>
  )
}

export function HouseholdDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const { hasPermission, user } = useAuth()
  const canView = hasPermission('household.view')
  const back = useBack(
    { label: 'Households', to: '/mda/beneficiaries?tab=households' },
    { label: 'Households', to: '/households' },
  )
  const { data: household, isLoading } = useHousehold(id, canView)
  const remove = useRemoveMember(id)
  const makeHead = useDesignateHead(id)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<HouseholdMembership | null>(null)

  if (!canView) return <NoAccess>You do not have permission to view households</NoAccess>
  if (isLoading) return <Loading label="Loading household" />
  if (!household) return <BlankPanel icon={House} title="This household was not found, or you may not see it" />

  const canEdit = hasPermission('household.edit') && user?.mda?.id != null && user.mda.id === household.owner_mda_id
  const members = household.members ?? []
  const past = (household.history ?? []).filter((member) => !member.is_open)
  const isHead = (member: HouseholdMembership) => household.head_beneficiary_id === member.beneficiary_id
  const head = household.head_name ?? members.find(isHead)?.beneficiary_name

  const person: Column<HouseholdMembership> = {
    key: 'name',
    header: 'Person',
    render: (member) => (
      <Link to={`/beneficiaries/${member.beneficiary_id}`} className={styles.link}>
        {nameOf(member)}
      </Link>
    ),
  }
  const role: Column<HouseholdMembership> = {
    key: 'role',
    header: 'Role',
    render: (member) => (isHead(member) ? <Badge variant="success">Head</Badge> : sentence(member.role_in_household)),
  }
  const joined: Column<HouseholdMembership> = {
    key: 'joined',
    header: 'Joined',
    render: (member) => formatDay(member.joined_at),
  }

  const add = canEdit && (
    <Button leftIcon={Plus} onClick={() => setAdding(true)}>
      Add member
    </Button>
  )

  return (
    <DetailPage title={head ? `${head}'s household` : 'Household with no head yet'} back={back} actions={add}>
      <div className={styles.stack}>
        <Panel title="Details">
          <Facts
            items={[
              { label: 'LGA', value: household.lga && titleCase(household.lga) },
              { label: 'Ward', value: household.ward },
              { label: 'Address', value: household.address },
              { label: 'Registered', value: formatDay(household.registration_date) },
            ]}
          />
        </Panel>

        <section>
          <h2 className={styles.sectionTitle}>Members</h2>
          <ListTable
            caption="Members"
            columns={[
              person,
              role,
              joined,
              ...(canEdit
                ? [
                    {
                      key: 'actions',
                      header: '',
                      align: 'right' as const,
                      render: (member: HouseholdMembership) => (
                        <Menu
                          label={`Actions for ${nameOf(member)}`}
                          actions={[
                            ...(isHead(member)
                              ? []
                              : [{ label: 'Make head', icon: Crown, onSelect: () => makeHead.mutate(member.beneficiary_id) }]),
                            { label: 'Remove', icon: Trash2, danger: true, onSelect: () => setRemoving(member) },
                          ]}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
            rows={members}
            getRowId={(member) => member.id}
            empty={<Blank icon={Users} title="No members" action={add} />}
          />
        </section>

        {past.length > 0 && (
          <section>
            <h2 className={styles.sectionTitle}>People who left</h2>
            <ListTable
              caption="People who left"
              columns={[
                person,
                { ...role, render: (member) => sentence(member.role_in_household) },
                joined,
                { key: 'left', header: 'Left', render: (member) => formatDay(member.left_at) },
              ]}
              rows={past}
              getRowId={(member) => member.id}
              empty={<Blank icon={History} title="No one has left" />}
            />
          </section>
        )}
      </div>

      {adding && <AddMemberModal household={household} onClose={() => setAdding(false)} />}

      <ConfirmDialog
        open={removing !== null}
        danger
        title={`Remove ${removing ? nameOf(removing) : 'this person'}?`}
        confirmLabel="Remove"
        loading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.beneficiary_id, { onSuccess: () => setRemoving(null) })}
      >
        They leave this household. Their own record stays.
      </ConfirmDialog>
    </DetailPage>
  )
}
