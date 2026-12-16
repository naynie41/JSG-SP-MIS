import { useState } from 'react'
import { ArrowRightLeft, House, PackagePlus, Pencil, UserX } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { BlankPanel, Loading, NoAccess, Page, Panel } from '@/components/Console'
import { BenefitsPanel } from '@/features/benefits/BenefitsPanel'
import { RecordDeliveryModal } from '@/features/benefits/DeliveryForm'
import { DetailPage, Facts } from '@/features/console/Detail'
import { useBack } from '@/features/console/useBack'
import { RaiseReferralModal } from '@/features/referrals/RaiseReferralModal'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { AccessGrantsPanel } from './AccessGrantsPanel'
import { ConsentPanel } from './ConsentPanel'
import { DocumentsPanel } from './DocumentsPanel'
import { EditBeneficiaryModal } from './EditBeneficiaryModal'
import { GENDER_LABELS, REGISTRATION_SOURCE_LABELS, titleCase } from './constants'
import { useBeneficiary } from './hooks'
import type { Beneficiary } from './types'
import styles from '@/features/console/console.module.css'

const placeOf = (person: Beneficiary) => [person.lga && titleCase(person.lga), person.ward].filter(Boolean).join(', ')

function ProfileTab({ person }: { person: Beneficiary }) {
  return (
    <div className={styles.grid}>
      <div className={styles.stack}>
        <Panel title="Person">
          <Facts
            items={[
              { label: 'Date of birth', value: formatDay(person.date_of_birth) },
              { label: 'Gender', value: person.gender && (GENDER_LABELS[person.gender] ?? sentence(person.gender)) },
              { label: 'Phone', value: person.phone },
              { label: 'NIN', value: person.nin },
              { label: 'BVN', value: person.bvn },
              { label: 'Address', value: person.address },
            ]}
          />
        </Panel>
        <Panel title="Record">
          <Facts
            items={[
              { label: 'Belongs to', value: person.owner_mda?.name },
              { label: 'Registered', value: formatDay(person.registration_date) },
              {
                label: 'Added from',
                value: REGISTRATION_SOURCE_LABELS[person.registration_source] ?? person.registration_source,
              },
              ...(person.original_record_id ? [{ label: 'ID in the source file', value: person.original_record_id }] : []),
              ...(person.import_batch_id
                ? [
                    {
                      label: 'Upload',
                      value: (
                        <Link to={`/imports/${person.import_batch_id}`} className={styles.link}>
                          Open the upload
                        </Link>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </Panel>
      </div>
      <div className={styles.stack}>
        <ConsentPanel beneficiary={person} />
        <AccessGrantsPanel beneficiary={person} />
      </div>
    </div>
  )
}

function HouseholdTab({ person }: { person: Beneficiary }) {
  const household = person.current_household
  if (!household) return <BlankPanel icon={House} title="Not in a household" />

  return (
    <Panel
      title="Household"
      aside={
        <Link to={`/households/${household.household_id}`} className={styles.link}>
          Open household
        </Link>
      }
    >
      <Facts
        items={[
          { label: 'Role', value: sentence(household.role_in_household) },
          { label: 'Joined', value: formatDay(household.joined_at) },
        ]}
      />
    </Panel>
  )
}

/** One person: who they are, what they received, and who may see their record. */
export function BeneficiaryDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { hasPermission, user } = useAuth()
  const canView = hasPermission('beneficiary.view')
  const back = useBack(
    { label: 'Beneficiaries', to: '/mda/beneficiaries' },
    { label: 'Beneficiaries', to: '/beneficiaries' },
  )
  const { data: person, isLoading } = useBeneficiary(id, canView)
  const [open, setOpen] = useState<'edit' | 'deliver' | 'refer' | null>(null)
  const close = () => setOpen(null)

  if (!canView) return <NoAccess>You do not have permission to view people</NoAccess>
  if (isLoading) return <Loading label="Loading person" />
  if (!person) return <BlankPanel icon={UserX} title="This person was not found, or you may not see them" />

  const isOwner = user?.mda?.id != null && user.mda.id === person.owner_mda_id
  const canEdit = hasPermission('beneficiary.edit') && isOwner

  return (
    <DetailPage
      title={person.full_name}
      back={back}
      badges={<Badge variant={statusVariant(person.status)}>{sentence(person.status)}</Badge>}
      sub={[placeOf(person), !isOwner && `Belongs to ${person.owner_mda?.name ?? 'another agency'}`]
        .filter(Boolean)
        .join('. ')}
      actions={
        <>
          {canEdit && (
            <Button variant="tertiary" leftIcon={Pencil} onClick={() => setOpen('edit')}>
              Edit
            </Button>
          )}
          {hasPermission('referral.create') && (
            <Button variant="tertiary" leftIcon={ArrowRightLeft} onClick={() => setOpen('refer')}>
              Refer
            </Button>
          )}
          {hasPermission('benefit.create') && (
            <Button leftIcon={PackagePlus} onClick={() => setOpen('deliver')}>
              Record delivery
            </Button>
          )}
        </>
      }
    >
      <Page
        label={person.full_name}
        tabs={[
          { id: 'profile', label: 'Profile', content: <ProfileTab person={person} /> },
          ...(hasPermission('benefit.view')
            ? [{ id: 'benefits', label: 'Benefits', content: <BenefitsPanel beneficiaryId={person.id} /> }]
            : []),
          {
            id: 'documents',
            label: 'Documents',
            content: <DocumentsPanel beneficiaryId={person.id} canManage={canEdit} />,
          },
          { id: 'household', label: 'Household', content: <HouseholdTab person={person} /> },
        ]}
      />

      {open === 'edit' && <EditBeneficiaryModal open beneficiary={person} onClose={close} />}
      {open === 'deliver' && <RecordDeliveryModal person={person} onClose={close} />}
      {open === 'refer' && <RaiseReferralModal open person={person} onClose={close} />}
    </DetailPage>
  )
}
