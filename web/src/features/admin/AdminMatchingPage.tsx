import { History, ListChecks } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { Blank, ListTable, LoadError, Muted, NoAccess, Page } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { MatchingConfigPage } from '@/features/registry/MatchingConfigPage'
import { MATCH_FIELD_LABELS } from '@/features/registry/constants'
import { useMatchingVersions } from '@/features/registry/hooks'
import type { MatchingConfig } from '@/features/registry/types'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { sentence } from '@/lib/utils/text'
import { useRegistryRules } from './hooks'
import type { RegistryRuleField } from './types'

const fieldName = (key: string) => MATCH_FIELD_LABELS[key] ?? sentence(key)
const percent = (share: number) => `${Math.round(share * 100)}%`

/* -------------------------------------------------------------------- checks */

/** The server's rule for each field, in words. A field not listed shows the rule itself. */
const MUST_BE: Record<string, string> = {
  first_name: 'Text',
  middle_name: 'Text',
  last_name: 'Text',
  nin: '11 digits, not used before',
  bvn: '11 digits, not used before',
  phone: 'Nigerian number, 11 digits',
  date_of_birth: 'A past date after 1900',
  gender: 'From the list',
  address: 'Up to 500 characters',
  lga: 'One of the 27 LGAs',
  ward: 'A ward in that LGA',
}

const CHECK_COLUMNS: Column<RegistryRuleField>[] = [
  { key: 'field', header: 'Field', render: (rule) => <strong>{fieldName(rule.field)}</strong> },
  { key: 'required', header: 'Required', render: (rule) => (rule.required ? 'Yes' : <Muted>No</Muted>) },
  { key: 'must', header: 'Must be', render: (rule) => MUST_BE[rule.field] ?? rule.constraints.join(', ') },
  {
    key: 'wrong',
    header: 'If it is wrong',
    render: (rule) =>
      rule.identity ? (
        <Badge variant="danger">Row is rejected</Badge>
      ) : (
        <Badge variant="warning">Field is flagged</Badge>
      ),
  },
]

/**
 * The checks every record passes on its way in. Read only: how identity fields are handled
 * is a locked decision (Decisions §9), served from the class that enforces it.
 */
function ChecksPanel() {
  const { data, isLoading, refetch } = useRegistryRules()
  if (!isLoading && !data) return <LoadError what="field checks" onRetry={() => void refetch()} />

  return (
    <ListTable
      caption="Field checks"
      columns={CHECK_COLUMNS}
      rows={data?.fields ?? []}
      getRowId={(rule) => rule.field}
      loading={isLoading}
      perPage={20}
      empty={<Blank icon={ListChecks} title="No field checks" />}
    />
  )
}

/* ------------------------------------------------------------------ versions */

const VERSION_COLUMNS: Column<MatchingConfig>[] = [
  { key: 'version', header: 'Version', render: (config) => <strong>{config.version}</strong> },
  { key: 'note', header: 'Note', render: (config) => config.description ?? <Muted>None</Muted> },
  {
    key: 'exact',
    header: 'Always the same person',
    render: (config) =>
      config.deterministic_rules.map((rule) => rule.map(fieldName).join(' + ')).join(', then ') || <Muted>None</Muted>,
  },
  { key: 'review', header: 'Review from', align: 'right', render: (config) => percent(config.review_threshold) },
  {
    key: 'auto',
    header: 'Auto-accept from',
    align: 'right',
    render: (config) =>
      config.auto_accept_threshold === null ? <Muted>Off</Muted> : percent(config.auto_accept_threshold),
  },
  { key: 'published', header: 'Published', render: (config) => formatDay(config.created_at) },
  {
    key: 'status',
    header: 'Status',
    render: (config) => (config.is_active ? <Badge variant="success">In use</Badge> : <Muted>Replaced</Muted>),
  },
]

/** Every publish makes a new version and never edits an old one. */
function VersionsPanel() {
  const { hasPermission } = useAuth()
  const canView = hasPermission('matching.view')
  const { data, isLoading, refetch } = useMatchingVersions(canView)

  if (!canView) return <NoAccess>You do not have permission to view matching rules.</NoAccess>
  if (!isLoading && !data) return <LoadError what="versions" onRetry={() => void refetch()} />

  return (
    <ListTable
      caption="Versions"
      columns={VERSION_COLUMNS}
      rows={data ?? []}
      getRowId={(config) => config.id}
      loading={isLoading}
      empty={<Blank icon={History} title="No versions yet" />}
    />
  )
}

/** How duplicates are found, and the checks each field passes on the way in. */
export function AdminMatchingPage() {
  return (
    <Page
      label="Matching rules"
      tabs={[
        { id: 'rules', label: 'Rules', content: <MatchingConfigPage embedded /> },
        { id: 'checks', label: 'Field checks', content: <ChecksPanel /> },
        { id: 'versions', label: 'Versions', content: <VersionsPanel /> },
      ]}
    />
  )
}
