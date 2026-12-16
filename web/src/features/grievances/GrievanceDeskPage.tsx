import { useState } from 'react'
import { MessageSquareWarning, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, FilterSelect, ListTable, LoadError, Muted, NoAccess, PageActions, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { ListPage } from '@/features/console/Detail'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import {
  GRIEVANCE_CATEGORY_LABELS,
  GRIEVANCE_CATEGORY_OPTIONS,
  GRIEVANCE_CHANNEL_LABELS,
  GRIEVANCE_STATUS_LABELS,
} from './constants'
import { LogGrievanceModal } from './LogGrievanceModal'
import { useGrievances } from './hooks'
import type { Grievance } from './types'

const PER_PAGE = 25
const STATUSES = Object.entries(GRIEVANCE_STATUS_LABELS).map(([value, label]) => ({ value, label }))
const NO_FILTER = { status: '', category: '', assignee: '' }

export function GrievanceStatusBadge({ status }: { status: Grievance['status'] }) {
  return <Badge variant={statusVariant(`grievance.${status}`)}>{GRIEVANCE_STATUS_LABELS[status]}</Badge>
}

/** Whether it has gone past the time allowed for its category (FR-GRM-03). */
export function GrievanceSla({ grievance }: { grievance: Pick<Grievance, 'sla_breached_at' | 'escalation_level' | 'status'> }) {
  if (grievance.sla_breached_at !== null || grievance.escalation_level > 0) return <Badge variant="danger">Overdue</Badge>
  return <Muted>{['resolved', 'closed'].includes(grievance.status) ? 'Finished' : 'On time'}</Muted>
}

/** The first line of what was reported, short enough for a table cell. */
const summary = (text: string) => (text.length > 80 ? `${text.slice(0, 80).trimEnd()}…` : text)

/** The grievances this organisation handles, and the form to log one. */
export function GrievanceList() {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const [filter, setFilter] = useState(NO_FILTER)
  const [page, setPage] = useState(1)
  const [logging, setLogging] = useState(false)

  const { data, isLoading, refetch } = useGrievances({
    page,
    status: filter.status || undefined,
    category: filter.category || undefined,
    assignee: filter.assignee === 'me' ? 'me' : undefined,
  })

  const set = (key: keyof typeof filter) => (value: string) => {
    setFilter({ ...filter, [key]: value })
    setPage(1)
  }

  const logGrievance = hasPermission('grievance.create') && (
    <Button leftIcon={Plus} onClick={() => setLogging(true)}>
      Log grievance
    </Button>
  )

  const columns: Column<Grievance>[] = [
    {
      key: 'grievance',
      header: 'Grievance',
      render: (g) => <TwoLine main={summary(g.description)} sub={GRIEVANCE_CATEGORY_LABELS[g.category]} />,
    },
    {
      key: 'person',
      header: 'Person',
      render: (g) =>
        g.beneficiary_name ?? <Muted>{g.beneficiary_id ? 'Name not available' : 'No one in particular'}</Muted>,
    },
    {
      key: 'received',
      header: 'Received',
      render: (g) => <TwoLine main={formatDay(g.timeline.created_at)} sub={GRIEVANCE_CHANNEL_LABELS[g.channel]} />,
    },
    { key: 'assignee', header: 'Assigned to', render: (g) => g.assignee_name ?? <Muted>No one yet</Muted> },
    { key: 'status', header: 'Status', render: (g) => <GrievanceStatusBadge status={g.status} /> },
    { key: 'due', header: 'Due', render: (g) => <GrievanceSla grievance={g} /> },
    {
      key: 'open',
      header: '',
      align: 'right',
      render: (g) => (
        <Button
          size="sm"
          variant="tertiary"
          aria-label={`Open: ${summary(g.description)}`}
          onClick={() => navigate(`/grievances/${g.id}`)}
        >
          Open
        </Button>
      ),
    },
  ]

  return (
    <>
      <PageActions>{logGrievance}</PageActions>

      {!isLoading && !data ? (
        <LoadError what="grievances" onRetry={() => void refetch()} />
      ) : (
        <ListTable
          caption="Grievances"
          columns={columns}
          rows={data?.items ?? []}
          getRowId={(g) => g.id}
          loading={isLoading}
          toolbar={
            <>
              <FilterSelect label="All statuses" options={STATUSES} value={filter.status} onChange={set('status')} />
              <FilterSelect
                label="All categories"
                options={GRIEVANCE_CATEGORY_OPTIONS}
                value={filter.category}
                onChange={set('category')}
              />
              <FilterSelect
                label="Assigned to anyone"
                options={[{ value: 'me', label: 'Assigned to me' }]}
                value={filter.assignee}
                onChange={set('assignee')}
              />
            </>
          }
          server={{
            page,
            perPage: data?.pagination?.per_page ?? PER_PAGE,
            total: data?.pagination?.total ?? data?.items.length ?? 0,
            onPage: setPage,
            onClear: Object.values(filter).some(Boolean) ? () => setFilter(NO_FILTER) : undefined,
          }}
          empty={<Blank icon={MessageSquareWarning} title="No grievances" action={logGrievance} />}
        />
      )}

      {logging && (
        <LogGrievanceModal
          open
          onClose={() => setLogging(false)}
          onLogged={(grievance) => navigate(`/grievances/${grievance.id}`)}
        />
      )}
    </>
  )
}

export function GrievanceDeskPage() {
  const { hasPermission } = useAuth()
  if (!hasPermission('grievance.view')) return <NoAccess>You do not have permission to view grievances</NoAccess>

  return (
    <ListPage title="Grievances">
      <GrievanceList />
    </ListPage>
  )
}
