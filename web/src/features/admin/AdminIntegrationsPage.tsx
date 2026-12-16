import { useState } from 'react'
import { Columns3, History, PlugZap, Power, PowerOff } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, BlankPanel, ListTable, LoadError, Muted, Page, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import { ConnectorMappingModal } from '@/features/sync/ConnectorMappingModal'
import {
  isSyncUnavailable,
  useSetConnectorEnabled,
  useSyncConnectors,
  useSyncRuns,
  useTriggerSync,
} from '@/features/sync/hooks'
import type { SyncConnector, SyncRun } from '@/features/sync/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDateTime } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import styles from '@/features/console/console.module.css'

const count = (value: number | null | undefined) => (value ?? 0).toLocaleString()

/** Synchronization is not running on this deployment (or not for this account). */
function SyncOff() {
  return <BlankPanel icon={PlugZap} title="Connections are not turned on" />
}

/**
 * A connector's column match (Decisions §11). "Needs review" is kept apart from "Not
 * configured": the first was working and has stopped, the second was never set up.
 */
function ColumnsCell({ mapping }: { mapping: SyncConnector['mapping'] }) {
  if (mapping.status === 'confirmed') return <>Confirmed</>
  if (mapping.status === 'never_configured') return <Badge variant="neutral">Not configured</Badge>
  return (
    <>
      <Badge variant="warning">Needs review</Badge>
      <TwoLine main={null} sub={mapping.stale_reason ?? 'The source’s fields changed'} />
    </>
  )
}

function SystemsPanel() {
  const { hasPermission } = useAuth()
  const canRun = hasPermission('sync.run')
  const { data, isLoading, error, refetch } = useSyncConnectors()
  const trigger = useTriggerSync()
  const setEnabled = useSetConnectorEnabled()
  const [mapping, setMapping] = useState<SyncConnector | null>(null)

  if (isSyncUnavailable(error)) return <SyncOff />
  if (error) return <LoadError what="connected systems" onRetry={() => void refetch()} />

  const columns: Column<SyncConnector>[] = [
    { key: 'name', header: 'System', render: (c) => <TwoLine main={c.name} sub={sentence(c.source)} /> },
    { key: 'mda', header: 'MDA', render: (c) => c.owner_mda?.name ?? <Muted>None</Muted> },
    { key: 'columns', header: 'Columns', render: (c) => <ColumnsCell mapping={c.mapping} /> },
    { key: 'runs', header: 'Runs', render: (c) => (c.schedule ? sentence(c.schedule) : 'By hand') },
    {
      key: 'last',
      header: 'Last run',
      render: (c) => (c.last_run_at ? formatDateTime(c.last_run_at) : <Muted>Never</Muted>),
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => <Badge variant={c.enabled ? 'success' : 'neutral'}>{c.enabled ? 'On' : 'Off'}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (c) =>
        canRun && (
          <div className={styles.actions}>
            <Button
              size="sm"
              variant="tertiary"
              disabled={!c.enabled || c.mapping.status !== 'confirmed' || trigger.isPending}
              onClick={() => trigger.mutate(c.id)}
            >
              Sync now
            </Button>
            <Menu
              label={`Actions for ${c.name}`}
              actions={[
                { label: 'Match columns', icon: Columns3, onSelect: () => setMapping(c) },
                c.enabled
                  ? {
                      label: 'Turn off',
                      icon: PowerOff,
                      onSelect: () => setEnabled.mutate({ id: c.id, enabled: false }),
                    }
                  : {
                      label: 'Turn on',
                      icon: Power,
                      // Refused by the server too until the columns are confirmed. Turning
                      // off is always allowed, so nobody is stuck with a feed they cannot stop.
                      disabled: !c.mapping.can_enable,
                      onSelect: () => setEnabled.mutate({ id: c.id, enabled: true }),
                    },
              ]}
            />
          </div>
        ),
    },
  ]

  return (
    <>
      <ListTable
        caption="Connected systems"
        columns={columns}
        rows={data ?? []}
        getRowId={(c) => c.id}
        loading={isLoading}
        empty={<Blank icon={PlugZap} title="No connected systems" />}
      />
      {/* Keyed per connector so one connector's answers never carry into another's. */}
      {mapping !== null && (
        <ConnectorMappingModal key={mapping.id} connector={mapping} onClose={() => setMapping(null)} />
      )}
    </>
  )
}

const RUN_COLUMNS: Column<SyncRun>[] = [
  { key: 'when', header: 'When', render: (run) => formatDateTime(run.started_at ?? run.created_at) },
  { key: 'source', header: 'Source', render: (run) => (run.source ? sentence(run.source) : <Muted>Unknown</Muted>) },
  { key: 'trigger', header: 'Started by', render: (run) => sentence(run.trigger) },
  {
    key: 'status',
    header: 'Status',
    render: (run) => (
      <>
        <Badge variant={statusVariant(`batch.${run.status}`)}>{sentence(run.status)}</Badge>
        {run.error && <TwoLine main={null} sub={run.error} />}
      </>
    ),
  },
  { key: 'fetched', header: 'Fetched', align: 'right', render: (run) => count(run.summary.fetched) },
  { key: 'created', header: 'Created', align: 'right', render: (run) => count(run.summary.created) },
  { key: 'updated', header: 'Updated', align: 'right', render: (run) => count(run.summary.updated) },
  { key: 'flagged', header: 'Flagged', align: 'right', render: (run) => count(run.summary.flagged) },
  { key: 'errors', header: 'Errors', align: 'right', render: (run) => count(run.summary.errors) },
]

function HistoryPanel() {
  const { data, isLoading, error, refetch } = useSyncRuns()

  if (isSyncUnavailable(error)) return <SyncOff />
  if (error) return <LoadError what="sync history" onRetry={() => void refetch()} />

  return (
    <ListTable
      caption="Sync history"
      columns={RUN_COLUMNS}
      rows={data?.items ?? []}
      getRowId={(run) => run.id}
      loading={isLoading}
      empty={<Blank icon={History} title="No syncs yet" />}
    />
  )
}

/** Systems that feed the registry, and what each sync brought in. */
export function AdminIntegrationsPage() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('sync.view')

  return (
    <Page
      label="Integrations"
      tabs={[
        { id: 'systems', label: 'Connected systems', content: canView ? <SystemsPanel /> : <SyncOff /> },
        { id: 'history', label: 'Sync history', content: canView ? <HistoryPanel /> : <SyncOff /> },
      ]}
    />
  )
}
