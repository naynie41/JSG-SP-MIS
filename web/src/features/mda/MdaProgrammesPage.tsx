import { useState } from 'react'
import { ChartColumn, ClipboardList, Eye, List, Plus, Send } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import {
  Blank,
  ListTable,
  LoadError,
  Loading,
  Muted,
  NoAccess,
  Page,
  PageActions,
  Segmented,
  TwoLine,
} from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import { BarPanel } from '@/features/console/charts'
import { BenefitTypesPanel, BudgetPanel, programmeSpend, ReachPanel } from '@/features/console/reports'
import { useStartNew } from '@/features/console/useStartNew'
import { useDashboard } from '@/features/dashboard/hooks'
import { ActivityFormModal } from '@/features/programmes/ActivityFormModal'
import { ActivityTable } from '@/features/programmes/ActivityTable'
import { ProgrammeFormModal } from '@/features/programmes/ProgrammeFormModal'
import { useAllActivities, useAllProgrammes, useProgrammeDecision } from '@/features/programmes/hooks'
import type { Programme } from '@/features/programmes/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { sentence } from '@/lib/utils/text'
import { useWorkspaceIdentity } from './workspaceIdentity'
import styles from '@/features/console/console.module.css'

/**
 * While a decision is open it is the only status worth showing: whatever the delivery
 * status says, nothing can happen under the programme yet (Decisions §10).
 */
export function ProgrammeBadge({ programme }: { programme: Programme }) {
  if (programme.approval_status === 'approved') {
    return <Badge variant={statusVariant(`programme.${programme.status}`)}>{sentence(programme.status)}</Badge>
  }
  return (
    <Badge variant={statusVariant(`approval.${programme.approval_status}`)}>
      {programme.approval_status === 'pending' ? 'Waiting for approval' : 'Sent back'}
    </Badge>
  )
}

function ProgrammeCharts({ programmes }: { programmes: Programme[] }) {
  const { data, isLoading, refetch } = useDashboard()

  if (isLoading) return <Loading label="Loading charts" />
  if (!data) return <LoadError what="charts" onRetry={() => void refetch()} />

  return (
    <div className={styles.grid}>
      <ReachPanel metrics={data.metrics} minimum={data.min_cell_size ?? null} />
      <BudgetPanel title="Budget delivered" rows={programmeSpend(data.metrics)} />
      <BarPanel
        title="Activities by programme"
        unit="activities"
        rows={programmes
          .filter((p) => (p.activities_count ?? 0) > 0)
          .sort((a, b) => (b.activities_count ?? 0) - (a.activities_count ?? 0))
          .slice(0, 12)
          .map((p) => ({ label: p.name, value: p.activities_count ?? 0 }))}
      />
      <BenefitTypesPanel metrics={data.metrics} />
    </div>
  )
}

/** The catalogue programmes assigned to this organisation, and the ones it made itself. */
function ProgrammesPanel({ startNew }: { startNew: boolean }) {
  const navigate = useNavigate()
  const identity = useWorkspaceIdentity()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('programme.create')
  const canCreateActivity = hasPermission('activity.create')
  const decide = useProgrammeDecision()

  const { data: programmes = [], isLoading, error, refetch } = useAllProgrammes()
  const [view, setView] = useState<'list' | 'charts'>('list')
  const [form, setForm] = useState<{ open: boolean; programme: Programme | null }>({
    open: startNew && canCreate,
    programme: null,
  })
  const [activityFor, setActivityFor] = useState<string | null>(null)

  if (error) return <LoadError what="programmes" onRetry={() => void refetch()} />

  const newProgramme = canCreate && (
    <Button leftIcon={Plus} onClick={() => setForm({ open: true, programme: null })}>
      New programme
    </Button>
  )

  const columns: Column<Programme>[] = [
    {
      key: 'name',
      header: 'Programme',
      render: (p) => (
        <TwoLine
          main={
            <Link to={`/mda/programmes/${p.id}`} className={styles.link}>
              {p.name}
            </Link>
          }
          // The reason is all the owner has to work from, so it sits on the row.
          sub={p.approval_status === 'rejected' ? p.decision_note : undefined}
        />
      ),
    },
    { key: 'type', header: 'For', render: (p) => (p.type === 'household' ? 'Households' : 'Individuals') },
    {
      key: 'benefit',
      header: 'Benefit',
      render: (p) => (p.benefit_category ? sentence(p.benefit_category) : <Muted>Not set</Muted>),
    },
    {
      key: 'owner',
      header: 'Created by',
      render: (p) => (p.is_central === false ? `Your ${identity.org}` : 'State catalogue'),
    },
    {
      key: 'activities',
      header: 'Your activities',
      align: 'right',
      render: (p) => (p.activities_count ?? 0).toLocaleString(),
    },
    { key: 'status', header: 'Status', render: (p) => <ProgrammeBadge programme={p} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (p) =>
        p.approval_status === 'rejected' && canCreate ? (
          <span className={styles.actions}>
            <Button size="sm" variant="tertiary" onClick={() => setForm({ open: true, programme: p })}>
              Edit
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={Send}
              loading={decide.isPending && decide.variables?.id === p.id}
              onClick={() => decide.mutate({ id: p.id, action: 'submit' })}
            >
              Send again
            </Button>
          </span>
        ) : (
          <Menu
            label={`Actions for ${p.name}`}
            actions={[
              { label: 'Open', icon: Eye, onSelect: () => navigate(`/mda/programmes/${p.id}`) },
              // The server refuses an activity under a programme nobody has approved.
              ...(canCreateActivity && p.approval_status === 'approved'
                ? [{ label: 'New activity', icon: Plus, onSelect: () => setActivityFor(p.id) }]
                : []),
            ]}
          />
        ),
    },
  ]

  return (
    <>
      <PageActions>{newProgramme}</PageActions>

      {programmes.length > 0 && hasPermission('dashboard.view') && (
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: 'list', label: 'List', icon: List },
            { value: 'charts', label: 'Charts', icon: ChartColumn },
          ]}
        />
      )}

      {view === 'charts' ? (
        <ProgrammeCharts programmes={programmes} />
      ) : (
        <ListTable
          caption="Programmes"
          columns={columns}
          rows={programmes}
          getRowId={(p) => p.id}
          loading={isLoading}
          search={{ label: 'Search programmes', text: (p) => p.name }}
          filters={[
            {
              label: 'All programmes',
              options: [
                { value: 'with', label: 'With activities' },
                { value: 'without', label: 'No activities yet' },
              ],
              test: (p, value) => (p.activities_count ?? 0) > 0 === (value === 'with'),
            },
            {
              label: 'Created by anyone',
              options: [
                { value: 'state', label: 'State catalogue' },
                { value: 'own', label: `Your ${identity.org}` },
              ],
              test: (p, value) => (p.is_central === false) === (value === 'own'),
            },
          ]}
          empty={
            <Blank icon={ClipboardList} title="No programmes yet" action={newProgramme}>
              Ask the System Administrator to assign the ones you deliver{canCreate && ', or create your own'}
            </Blank>
          }
        />
      )}

      <ProgrammeFormModal
        key={form.programme?.id ?? 'new'}
        open={form.open}
        programme={form.programme}
        forApproval
        onClose={() => setForm({ open: false, programme: null })}
      />
      {activityFor && <ActivityFormModal open programmeId={activityFor} onClose={() => setActivityFor(null)} />}
    </>
  )
}

function ActivitiesPanel({ startNew }: { startNew: boolean }) {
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

/** What this organisation delivers: its programmes, and its activities under them. */
export function MdaProgrammesPage() {
  const startNew = useStartNew()
  const { hasPermission } = useAuth()
  const tabs = [
    ...(hasPermission('programme.view')
      ? [{ id: 'programmes', label: 'Programmes', content: <ProgrammesPanel startNew={startNew} /> }]
      : []),
    ...(hasPermission('activity.view')
      ? [{ id: 'activities', label: 'Activities', content: <ActivitiesPanel startNew={startNew} /> }]
      : []),
  ]

  if (tabs.length === 0) return <NoAccess>You do not have permission to view programmes</NoAccess>

  return <Page label="Programmes" tabs={tabs} />
}
