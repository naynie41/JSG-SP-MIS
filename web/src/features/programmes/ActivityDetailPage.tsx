import { useState } from 'react'
import type { ReactNode } from 'react'
import { Copy, FileUp, Pencil, Users } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, consoleStyles, ListTable, LoadError, Loading, Muted, NoAccess, Page, Panel, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { COLOR, Split } from '@/features/console/charts'
import { DetailPage, Facts } from '@/features/console/Detail'
import { useBack } from '@/features/console/useBack'
import { SERVICE_STATUS_LABELS, titleCase } from '@/features/registry/constants'
import type { ServiceRequest } from '@/features/registry/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { formatNaira } from '@/lib/utils/money'
import { sentence } from '@/lib/utils/text'
import { ActivityFormModal } from './ActivityFormModal'
import { activityDates, ActivityStatusBadge } from './ActivityTable'
import { describeFunding } from './funding'
import { useActivity } from './hooks'
import type { ActivityBeneficiary, ActivityDetail } from './types'
import styles from '@/features/console/console.module.css'

/** NIN is not offered: it is masked, so the order would follow the mask. */
const SORTS: Record<string, { label: string; by: (person: ActivityBeneficiary) => string }> = {
  name: { label: 'Sort by name', by: (person) => person.full_name ?? '' },
  place: { label: 'Sort by LGA and ward', by: (person) => `${person.lga ?? ''} ${person.ward ?? ''}` },
  status: { label: 'Sort by status', by: (person) => person.beneficiary_status ?? '' },
  added: { label: 'Sort by date added', by: (person) => person.enrolled_on ?? '' },
}

const PEOPLE: Column<ActivityBeneficiary>[] = [
  {
    key: 'name',
    header: 'Person',
    render: (person) => (
      <TwoLine
        main={
          <Link to={`/beneficiaries/${person.beneficiary_id}`} className={styles.link}>
            {person.full_name ?? 'Name not available'}
          </Link>
        }
        sub={[person.lga && titleCase(person.lga), person.ward].filter(Boolean).join(', ')}
      />
    ),
  },
  { key: 'nin', header: 'NIN', render: (person) => person.nin ?? <Muted>Not recorded</Muted> },
  {
    key: 'status',
    header: 'Status',
    render: (person) =>
      person.beneficiary_status && (
        <Badge variant={statusVariant(person.beneficiary_status)}>{sentence(person.beneficiary_status)}</Badge>
      ),
  },
  { key: 'added', header: 'Added', render: (person) => formatDay(person.enrolled_on) },
]

const REQUESTS: Column<ServiceRequest>[] = [
  { key: 'person', header: 'Person', render: (r) => <strong>{r.beneficiary_name ?? 'Name not available'}</strong> },
  { key: 'owner', header: 'Record belongs to', render: (r) => r.owner_mda?.name ?? <Muted>Not available</Muted> },
  { key: 'asked', header: 'Asked', render: (r) => formatDay(r.created_at) },
  {
    key: 'answer',
    header: 'Answer',
    render: (r) => <Badge variant={statusVariant(`service_request.${r.status}`)}>{SERVICE_STATUS_LABELS[r.status]}</Badge>,
  },
]

function PeopleList({ people, action }: { people: ActivityBeneficiary[]; action: ReactNode }) {
  const [sort, setSort] = useState('name')
  const { by } = SORTS[sort]
  // Numeric, so "Ward 2" comes before "Ward 10".
  const sorted = [...people].sort((a, b) => by(a).localeCompare(by(b), undefined, { sensitivity: 'base', numeric: true }))

  return (
    <ListTable
      caption="People in this activity"
      columns={PEOPLE}
      rows={sorted}
      getRowId={(person) => person.enrollment_id}
      search={{ label: 'Search by name', text: (person) => person.full_name ?? '' }}
      toolbar={
        <select
          className={consoleStyles.control}
          aria-label="Sort people"
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          {Object.entries(SORTS).map(([key, { label }]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      }
      empty={<Blank icon={Users} title="No people yet" action={action} />}
    />
  )
}

function Details({ activity }: { activity: ActivityDetail }) {
  const areas = activity.locations.map((group) => {
    const name = group.lga_name ?? 'Unnamed LGA'
    return group.whole_lga ? `${name} (whole LGA)` : `${name}: ${group.wards.map((ward) => ward.ward_name).join(', ')}`
  })

  return (
    <Panel title="Details">
      <div className={styles.stack}>
        {activity.description && <p className={styles.prose}>{activity.description}</p>}
        <Facts
          items={[
            { label: 'Dates', value: activityDates(activity) },
            { label: 'Budget', value: activity.budget_amount == null ? null : formatNaira(activity.budget_amount) },
            { label: 'Funding', value: describeFunding(activity) },
            { label: 'Areas', value: areas.length > 0 && areas.map((area) => <div key={area}>{area}</div>) },
            ...(activity.location_description ? [{ label: 'Place', value: activity.location_description }] : []),
            ...(activity.involves_beneficiaries ? [] : [{ label: 'People', value: 'Does not register or serve people' }]),
          ]}
        />
      </div>
    </Panel>
  )
}

/** One activity: its plan, the people in it, and the requests it is waiting on (Decisions §10). */
export function ActivityDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { hasPermission, user } = useAuth()
  const canView = hasPermission('activity.view')
  const back = useBack({ label: 'Programmes', to: '/mda/programmes' }, { label: 'Activities', to: '/activities' })
  const { data: activity, isLoading, refetch } = useActivity(id, canView)
  const [editing, setEditing] = useState(false)

  if (!canView) return <NoAccess>You do not have permission to view activities</NoAccess>
  if (isLoading) return <Loading label="Loading activity" />
  if (!activity) return <LoadError what="this activity" onRetry={() => void refetch()} />

  const involves = activity.involves_beneficiaries
  const open = activity.status !== 'archived' && user?.mda?.id != null && user.mda.id === activity.owner_mda_id
  const { counts, import_summary: uploads, service_requests: requests } = activity
  const target = counts.target ?? 0

  const upload = open && involves && hasPermission('beneficiary.create') && (
    <Button leftIcon={FileUp} onClick={() => navigate(`/mda/beneficiaries?tab=imports&new=1&activity=${activity.id}`)}>
      Upload beneficiaries
    </Button>
  )

  return (
    <DetailPage
      title={activity.name}
      back={back}
      badges={<ActivityStatusBadge status={activity.status} />}
      sub={activity.programme?.name}
      actions={
        <>
          {open && hasPermission('activity.edit') && (
            <Button variant="tertiary" leftIcon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          {upload}
        </>
      }
    >
      <div className={styles.stack}>
        {involves ? (
          <div className={styles.grid}>
            <Details activity={activity} />
            <div className={styles.stack}>
              <Panel title="People reached">
                <Split
                  title="Target"
                  total={target}
                  parts={[
                    { label: 'added', value: counts.actual, color: COLOR.main },
                    { label: 'still to add', value: Math.max(0, target - counts.actual), color: COLOR.rest },
                  ]}
                />
              </Panel>
              {uploads && (
                <Panel title="From uploads">
                  <Facts
                    items={[
                      { label: 'New people', value: uploads.committed_rows.toLocaleString() },
                      { label: 'Already registered', value: uploads.served_rows.toLocaleString() },
                      { label: 'Rejected rows', value: uploads.rejected_rows.toLocaleString() },
                    ]}
                  />
                </Panel>
              )}
            </div>
          </div>
        ) : (
          <Details activity={activity} />
        )}

        {involves && (
          <div>
            <Page
              label={activity.name}
              tabs={[
                { id: 'people', label: 'People', content: <PeopleList people={activity.beneficiaries} action={upload} /> },
                {
                  id: 'requests',
                  label: 'Requests to serve',
                  count: requests.filter((request) => request.status === 'pending').length,
                  content: (
                    <ListTable
                      caption="Requests to serve from this activity"
                      columns={REQUESTS}
                      rows={requests}
                      getRowId={(request) => request.id}
                      empty={<Blank icon={Copy} title="No requests to serve" />}
                    />
                  ),
                },
              ]}
            />
          </div>
        )}
      </div>

      {editing && <ActivityFormModal open activity={activity} onClose={() => setEditing(false)} />}
    </DetailPage>
  )
}
