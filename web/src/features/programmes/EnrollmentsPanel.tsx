import { useState } from 'react'
import { GraduationCap, LogOut, UserPlus, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, FilterSelect, ListTable, LoadError, Muted, PageActions } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import type { MenuAction } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { GraduationModal } from '@/features/graduation/GraduationModal'
import { useMdas } from '@/features/mdas/hooks'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { EnrollModal } from './EnrollModal'
import { useEnrollments, useUpdateEnrollment } from './hooks'
import type { Enrollment, Programme } from './types'
import styles from '@/features/console/console.module.css'

const PER_PAGE = 25
const STATUSES = ['enrolled', 'suspended', 'exited', 'graduated'].map((value) => ({ value, label: sentence(value) }))

const nameOf = (enrollment: Enrollment) =>
  enrollment.subject_name ?? (enrollment.household_id ? 'Household with no head' : 'Name not available')

/** Who is in a programme, and what can be done about each (FR-PRG-03, FR-GRD-02). */
export function EnrollmentsPanel({ programme }: { programme: Programme }) {
  const { hasPermission, user } = useAuth()
  const acrossMdas = !user?.mda
  const households = programme.type === 'household'
  const canEnroll =
    hasPermission('enrollment.create') && programme.approval_status === 'approved' && programme.status !== 'archived'
  // Enrolling and changing an enrolment are separate permissions on the server.
  const canRemove = hasPermission('enrollment.edit')
  const canGraduate = hasPermission('graduation.view')
  const { data: mdas } = useMdas(acrossMdas && hasPermission('mda.view'))

  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const { data, isLoading, refetch } = useEnrollments(programme.id, { page, per_page: PER_PAGE, status })
  const update = useUpdateEnrollment(programme.id)

  const [enrolling, setEnrolling] = useState(false)
  const [graduating, setGraduating] = useState<Enrollment | null>(null)
  const [exiting, setExiting] = useState<Enrollment | null>(null)

  if (!isLoading && !data) return <LoadError what="enrolments" onRetry={() => void refetch()} />

  const enroll = canEnroll && (
    <Button leftIcon={UserPlus} onClick={() => setEnrolling(true)}>
      {households ? 'Enrol households' : 'Enrol people'}
    </Button>
  )

  const actionsFor = (enrollment: Enrollment): MenuAction[] => [
    ...(canGraduate ? [{ label: 'Graduation', icon: GraduationCap, onSelect: () => setGraduating(enrollment) }] : []),
    ...(canRemove && enrollment.status === 'enrolled'
      ? [{ label: 'Remove from programme', icon: LogOut, danger: true, onSelect: () => setExiting(enrollment) }]
      : []),
  ]

  const columns: Column<Enrollment>[] = [
    {
      key: 'name',
      header: households ? 'Head of household' : 'Person',
      render: (e) =>
        hasPermission(e.household_id ? 'household.view' : 'beneficiary.view') ? (
          <Link
            to={e.household_id ? `/households/${e.household_id}` : `/beneficiaries/${e.beneficiary_id}`}
            className={styles.link}
          >
            {nameOf(e)}
          </Link>
        ) : (
          nameOf(e)
        ),
    },
    ...(acrossMdas
      ? [
          {
            key: 'mda',
            header: 'Enrolled by',
            render: (e: Enrollment) => mdas?.find((mda) => mda.id === e.mda_id)?.name ?? <Muted>Not available</Muted>,
          },
        ]
      : []),
    { key: 'enrolled', header: 'Enrolled', render: (e) => formatDay(e.enrolled_on) },
    {
      key: 'eligibility',
      header: 'Eligibility',
      render: (e) =>
        e.eligibility_flagged ? <Badge variant="warning">Does not meet the rules</Badge> : <Muted>Eligible</Muted>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (e) => <Badge variant={statusVariant(`enrollment.${e.status}`)}>{sentence(e.status)}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (e) => {
        const actions = actionsFor(e)
        return actions.length > 0 && <Menu label={`Actions for ${nameOf(e)}`} actions={actions} />
      },
    },
  ]

  return (
    <>
      <PageActions>{enroll}</PageActions>
      <ListTable
        caption={households ? 'Households enrolled' : 'People enrolled'}
        columns={columns}
        rows={data?.items ?? []}
        getRowId={(e) => e.id}
        loading={isLoading}
        toolbar={
          <FilterSelect
            label="All statuses"
            options={STATUSES}
            value={status}
            onChange={(value) => {
              setStatus(value)
              setPage(1)
            }}
          />
        }
        server={{
          page,
          perPage: PER_PAGE,
          total: data?.pagination?.total ?? data?.items.length ?? 0,
          onPage: setPage,
          onClear: status ? () => setStatus('') : undefined,
        }}
        empty={<Blank icon={Users} title="No one is enrolled yet" action={enroll} />}
      />

      {enrolling && <EnrollModal open programme={programme} onClose={() => setEnrolling(false)} />}
      {graduating && (
        <GraduationModal
          open
          enrollmentId={graduating.id}
          label={nameOf(graduating)}
          onClose={() => setGraduating(null)}
        />
      )}
      <ConfirmDialog
        open={exiting !== null}
        danger
        title="Remove from this programme?"
        confirmLabel="Remove"
        loading={update.isPending}
        onCancel={() => setExiting(null)}
        onConfirm={() =>
          exiting && update.mutate({ id: exiting.id, status: 'exited' }, { onSettled: () => setExiting(null) })
        }
      >
        <strong>{exiting && nameOf(exiting)}</strong> stays registered, and their deliveries are kept.
      </ConfirmDialog>
    </>
  )
}
