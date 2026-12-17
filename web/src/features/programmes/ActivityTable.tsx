import { useState } from 'react'
import type { ReactNode } from 'react'
import { Archive, ArchiveRestore, CalendarPlus, Eye, FileUp, Pencil } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Blank, ListTable, Muted, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import type { MenuAction } from '@/components/Menu/Menu'
import { ConfirmDialog } from '@/components/Modal/ConfirmDialog'
import { useMdas } from '@/features/mdas/hooks'
import { summariseLocations } from '@/features/reference/format'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { formatNaira } from '@/lib/utils/money'
import { sentence } from '@/lib/utils/text'
import { ActivityFormModal } from './ActivityFormModal'
import { useArchiveActivity, useRestoreActivity } from './hooks'
import type { Activity } from './types'
import styles from '@/features/console/console.module.css'

const STATUSES = ['draft', 'active', 'completed', 'archived'].map((value) => ({ value, label: sentence(value) }))

export function activityDates({ starts_on, ends_on }: Pick<Activity, 'starts_on' | 'ends_on'>): string | null {
  if (starts_on && ends_on) return `${formatDay(starts_on)} to ${formatDay(ends_on)}`
  if (starts_on) return `From ${formatDay(starts_on)}`
  return ends_on ? `Until ${formatDay(ends_on)}` : null
}

export function ActivityStatusBadge({ status }: { status: string }) {
  return <Badge variant={statusVariant(`activity.${status}`)}>{sentence(status)}</Badge>
}

interface ActivityTableProps {
  caption: string
  activities: Activity[]
  loading: boolean
  /** The programme under each name; leave out where the page is already one programme. */
  programmeName?: (id: string) => string | undefined
  /** The "New activity" button, offered on the empty list. */
  action?: ReactNode
}

/** The activities a reader may see, and what can be done to each. */
export function ActivityTable({ caption, activities, loading, programmeName, action }: ActivityTableProps) {
  const navigate = useNavigate()
  const { hasPermission, user } = useAuth()
  const canEdit = hasPermission('activity.edit')
  const canUpload = hasPermission('beneficiary.create')
  const acrossMdas = !user?.mda
  const { data: mdas } = useMdas(acrossMdas && hasPermission('mda.view'))
  const archive = useArchiveActivity()
  const restore = useRestoreActivity()
  const [editing, setEditing] = useState<Activity | null>(null)
  const [archiving, setArchiving] = useState<Activity | null>(null)

  function actionsFor(activity: Activity): MenuAction[] {
    const mine = user?.mda?.id === activity.owner_mda_id
    const archived = activity.status === 'archived'
    const actions: MenuAction[] = [
      { label: 'Open', icon: Eye, onSelect: () => navigate(`/activities/${activity.id}`) },
    ]
    if (mine && canEdit && !archived) {
      actions.push({ label: 'Edit', icon: Pencil, onSelect: () => setEditing(activity) })
    }
    if (mine && canUpload && !archived && activity.involves_beneficiaries) {
      actions.push({
        label: 'Upload beneficiaries',
        icon: FileUp,
        onSelect: () => navigate(`/mda/beneficiaries?tab=imports&new=1&activity=${activity.id}`),
      })
    }
    if (mine && canEdit) {
      actions.push(
        archived
          ? { label: 'Restore', icon: ArchiveRestore, onSelect: () => restore.mutate(activity.id) }
          : { label: 'Archive', icon: Archive, danger: true, onSelect: () => setArchiving(activity) },
      )
    }
    return actions
  }

  const columns: Column<Activity>[] = [
    {
      key: 'name',
      header: 'Activity',
      render: (a) => (
        <TwoLine
          main={
            <Link to={`/activities/${a.id}`} className={styles.link}>
              {a.name}
            </Link>
          }
          sub={programmeName?.(a.programme_id)}
        />
      ),
    },
    // Only a reader who sees every organisation needs telling which one runs it.
    ...(acrossMdas
      ? [
          {
            key: 'mda',
            header: 'Run by',
            render: (a: Activity) =>
              mdas?.find((mda) => mda.id === a.owner_mda_id)?.name ?? <Muted>Not available</Muted>,
          },
        ]
      : []),
    { key: 'dates', header: 'Dates', render: (a) => activityDates(a) ?? <Muted>Not set</Muted> },
    {
      key: 'areas',
      header: 'Areas',
      render: (a) => (a.locations.length > 0 ? summariseLocations(a.locations) : <Muted>Not set</Muted>),
    },
    {
      key: 'target',
      header: 'Target',
      align: 'right',
      // Never a zero: an activity with no beneficiaries has no target (Decisions §10).
      render: (a) =>
        a.involves_beneficiaries ? (a.target_beneficiaries ?? 0).toLocaleString() : <Muted>No beneficiaries</Muted>,
    },
    {
      key: 'budget',
      header: 'Budget',
      align: 'right',
      render: (a) => (a.budget_amount == null ? <Muted>Not set</Muted> : formatNaira(a.budget_amount)),
    },
    { key: 'status', header: 'Status', render: (a) => <ActivityStatusBadge status={a.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (a) => <Menu label={`Actions for ${a.name}`} actions={actionsFor(a)} />,
    },
  ]

  return (
    <>
      <ListTable
        caption={caption}
        columns={columns}
        rows={activities}
        getRowId={(a) => a.id}
        loading={loading}
        search={{ label: 'Search activities', text: (a) => `${a.name} ${programmeName?.(a.programme_id) ?? ''}` }}
        filters={[{ label: 'All statuses', options: STATUSES, test: (a, status) => a.status === status }]}
        empty={<Blank icon={CalendarPlus} title="No activities yet" action={action} />}
      />

      {editing && <ActivityFormModal open activity={editing} onClose={() => setEditing(null)} />}

      <ConfirmDialog
        open={archiving !== null}
        danger
        title="Archive this activity?"
        confirmLabel="Archive"
        loading={archive.isPending}
        onCancel={() => setArchiving(null)}
        onConfirm={() => archiving && archive.mutate(archiving.id, { onSettled: () => setArchiving(null) })}
      >
        <strong>{archiving?.name}</strong> leaves your lists. Its people and deliveries are kept, and you can restore it.
      </ConfirmDialog>
    </>
  )
}
