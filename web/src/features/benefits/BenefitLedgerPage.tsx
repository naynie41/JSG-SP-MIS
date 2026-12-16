import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChartColumn, Check, Eye, FileUp, HandHeart, List, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import {
  Blank,
  BlankPanel,
  FilterSelect,
  ListTable,
  LoadError,
  Loading,
  Muted,
  NoAccess,
  Page,
  PageActions,
  Segmented,
  Stats,
  TwoLine,
} from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { Menu } from '@/components/Menu/Menu'
import { BarPanel } from '@/features/console/charts'
import { ListPage } from '@/features/console/Detail'
import { ValuePanel } from '@/features/console/figures'
import { useDashboard } from '@/features/dashboard/hooks'
import { useMdas } from '@/features/mdas/hooks'
import { useAllProgrammes } from '@/features/programmes/hooks'
import { titleCase } from '@/features/registry/constants'
import { compactNaira } from '@/features/reports/charts/geometry'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { formatNaira } from '@/lib/utils/money'
import { BENEFIT_STATUS_LABELS, BENEFIT_TYPE_OPTIONS, benefitName } from './constants'
import { RecordDeliveryModal, VerifyDeliveryModal } from './DeliveryForm'
import { useBenefitAggregate, useBenefitFlags, useBenefits, useReviewFlag } from './hooks'
import type { Benefit, BenefitFlag } from './types'
import styles from '@/features/console/console.module.css'

const PER_PAGE = 25
const NO_FILTER = { benefit_type: '', programme_id: '', status: '' }

/* -------------------------------------------------------------------- charts */

function DeliveryCharts({ programmeName }: { programmeName: (id: string) => string }) {
  const { hasPermission, user } = useAuth()
  const acrossMdas = !user?.mda
  const byProgramme = useBenefitAggregate({ group_by: 'programme' })
  const byLga = useBenefitAggregate({ group_by: 'lga' })
  const byType = useBenefitAggregate({ group_by: 'benefit_type' })
  const byMda = useBenefitAggregate({ group_by: 'mda' }, acrossMdas)
  const mdas = useMdas(acrossMdas)
  const dashboard = useDashboard(undefined, hasPermission('dashboard.view'))

  const queries = [byProgramme, byLga, byType]
  if (queries.some((query) => query.isLoading)) return <Loading label="Loading charts" />
  if (!byProgramme.data || !byLga.data || !byType.data) {
    return <LoadError what="charts" onRetry={() => queries.forEach((query) => void query.refetch())} />
  }

  const value = (groups: { key: string | null; total_value: number }[], name: (key: string) => string) =>
    groups
      .filter((group) => group.total_value > 0)
      .sort((a, b) => b.total_value - a.total_value)
      .slice(0, 12)
      .map((group) => ({
        label: group.key ? name(group.key) : 'Not set',
        value: group.total_value,
        text: compactNaira(group.total_value),
      }))

  return (
    <>
      <Stats
        label="Delivered"
        items={[
          { label: 'Value delivered', value: compactNaira(byProgramme.data.totals.total_value) },
          { label: 'Deliveries', value: byProgramme.data.totals.benefit_count.toLocaleString() },
        ]}
      />
      <div className={styles.grid}>
        {dashboard.data && <ValuePanel points={dashboard.data.metrics.trends?.disbursement} />}
        <BarPanel
          title="Benefits by type"
          unit="benefits"
          rows={[...byType.data.groups]
            .sort((a, b) => b.benefit_count - a.benefit_count)
            .map((group) => ({ label: group.key ? benefitName(group.key) : 'Not set', value: group.benefit_count }))}
        />
        <BarPanel title="Value by programme" unit="value" rows={value(byProgramme.data.groups, programmeName)} />
        <BarPanel title="Value by LGA" unit="value" rows={value(byLga.data.groups, titleCase)} />
        {byMda.data && (
          <BarPanel
            title="Value by MDA"
            unit="value"
            rows={value(byMda.data.groups, (id) => mdas.data?.find((mda) => mda.id === id)?.name ?? 'Unnamed MDA')}
          />
        )}
      </div>
    </>
  )
}

/* ---------------------------------------------------------------- deliveries */

function DeliveryTable({ programmes, action }: { programmes: { value: string; label: string }[]; action: ReactNode }) {
  const navigate = useNavigate()
  const { hasPermission, user } = useAuth()
  const canVerify = hasPermission('benefit.approve')
  const [filter, setFilter] = useState(NO_FILTER)
  const [page, setPage] = useState(1)
  const [verifying, setVerifying] = useState<Benefit | null>(null)
  const { data, isLoading, refetch } = useBenefits({ page, ...filter })

  if (!isLoading && !data) return <LoadError what="deliveries" onRetry={() => void refetch()} />

  const set = (key: keyof typeof filter) => (value: string) => {
    setFilter({ ...filter, [key]: value })
    setPage(1)
  }
  const nameOf = (id: string) => programmes.find((programme) => programme.value === id)?.label

  const columns: Column<Benefit>[] = [
    {
      key: 'person',
      header: 'Person',
      render: (b) => <TwoLine main={b.beneficiary_name ?? 'Name not available'} sub={b.lga && titleCase(b.lga)} />,
    },
    {
      key: 'benefit',
      header: 'Benefit',
      render: (b) => (
        <TwoLine main={benefitName(b.benefit_type)} sub={b.quantity && `${Number(b.quantity)} ${b.unit ?? ''}`} />
      ),
    },
    {
      key: 'programme',
      header: 'Programme',
      render: (b) => b.programme_name ?? nameOf(b.programme_id) ?? <Muted>Not available</Muted>,
    },
    // Only a reader who sees every organisation needs telling which one delivered.
    ...(user?.mda
      ? []
      : [{ key: 'mda', header: 'Delivered by', render: (b: Benefit) => b.mda?.name ?? <Muted>Not available</Muted> }]),
    { key: 'date', header: 'Delivered', render: (b) => formatDay(b.delivery_date) },
    {
      key: 'value',
      header: 'Value',
      align: 'right',
      render: (b) => (b.monetary_value == null ? <Muted>Not set</Muted> : formatNaira(b.monetary_value)),
    },
    {
      key: 'status',
      header: 'Status',
      render: (b) => (
        <Badge variant={statusVariant(`benefit.${b.status}`)}>{BENEFIT_STATUS_LABELS[b.status] ?? b.status}</Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (b) => (
        <Menu
          label={`Actions for the delivery to ${b.beneficiary_name ?? 'this person'}`}
          actions={[
            { label: 'Open person', icon: Eye, onSelect: () => navigate(`/beneficiaries/${b.beneficiary_id}`) },
            ...(canVerify && b.status === 'recorded'
              ? [{ label: 'Verify', icon: ShieldCheck, onSelect: () => setVerifying(b) }]
              : []),
          ]}
        />
      ),
    },
  ]

  return (
    <>
      <ListTable
        caption="Deliveries"
        columns={columns}
        rows={data?.items ?? []}
        getRowId={(b) => b.id}
        loading={isLoading}
        toolbar={
          <>
            <FilterSelect
              label="All benefits"
              options={BENEFIT_TYPE_OPTIONS.map(({ value, label }) => ({ value, label: String(label) }))}
              value={filter.benefit_type}
              onChange={set('benefit_type')}
            />
            <FilterSelect
              label="All programmes"
              options={programmes}
              value={filter.programme_id}
              onChange={set('programme_id')}
            />
            <FilterSelect
              label="All statuses"
              options={Object.entries(BENEFIT_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
              value={filter.status}
              onChange={set('status')}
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
        empty={<Blank icon={HandHeart} title="Nothing delivered yet" action={action} />}
      />
      {verifying && <VerifyDeliveryModal benefit={verifying} onClose={() => setVerifying(null)} />}
    </>
  )
}

/** What has been delivered, as a list or as charts, and the form to record more. */
export function DeliveryList({ startNew = false }: { startNew?: boolean }) {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canRecord = hasPermission('benefit.create')
  const { data: programmes = [] } = useAllProgrammes(hasPermission('programme.view'))
  const [view, setView] = useState<'list' | 'charts'>('list')
  const [recording, setRecording] = useState(startNew && canRecord)

  const record = canRecord && (
    <Button leftIcon={HandHeart} onClick={() => setRecording(true)}>
      Record delivery
    </Button>
  )

  return (
    <>
      <PageActions>
        {canRecord && (
          <Button variant="tertiary" leftIcon={FileUp} onClick={() => navigate('/benefits/bulk')}>
            Upload a list
          </Button>
        )}
        {record}
      </PageActions>
      <Segmented
        label="View"
        value={view}
        onChange={setView}
        options={[
          { value: 'list', label: 'List', icon: List },
          { value: 'charts', label: 'Charts', icon: ChartColumn },
        ]}
      />
      {view === 'charts' ? (
        <DeliveryCharts programmeName={(id) => programmes.find((p) => p.id === id)?.name ?? 'Unnamed programme'} />
      ) : (
        <DeliveryTable programmes={programmes.map((p) => ({ value: p.id, label: p.name }))} action={record} />
      )}
      {recording && <RecordDeliveryModal onClose={() => setRecording(false)} />}
    </>
  )
}

/* ----------------------------------------------------------- double benefits */

/** People who may have had the same benefit twice. The delivery itself was never blocked. */
export function DoubleBenefits() {
  const { hasPermission, user } = useAuth()
  const canReview = hasPermission('benefit.approve')
  const { data, isLoading, refetch } = useBenefitFlags({ status: 'open' })
  const review = useReviewFlag()

  if (!isLoading && !data) return <LoadError what="possible double benefits" onRetry={() => void refetch()} />
  if (data?.length === 0) return <BlankPanel icon={Check} title="No possible double benefits" />

  /** The organisation on the other side of the pair from the reader's own. */
  const other = (flag: BenefitFlag) => (flag.other_mda_id === user?.mda?.id ? flag.from_mda : flag.other_mda)?.name

  const columns: Column<BenefitFlag>[] = [
    {
      key: 'person',
      header: 'Person',
      render: (f) => (
        <Link to={`/beneficiaries/${f.beneficiary_id}`} className={styles.link}>
          {f.beneficiary_name ?? 'Name not available'}
        </Link>
      ),
    },
    { key: 'benefit', header: 'Benefit', render: (f) => benefitName(f.benefit_type) },
    { key: 'also', header: 'Also given by', render: (f) => other(f) ?? <Muted>Not available</Muted> },
    { key: 'reason', header: 'Why it was flagged', render: (f) => f.reason },
    { key: 'flagged', header: 'Flagged', render: (f) => formatDay(f.created_at) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (f) =>
        canReview && (
          <span className={styles.actions}>
            <Button
              size="sm"
              variant="tertiary"
              disabled={review.isPending}
              aria-label={`Not a problem: ${f.beneficiary_name ?? 'this person'}`}
              onClick={() => review.mutate({ id: f.id, status: 'dismissed' })}
            >
              Not a problem
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={review.isPending}
              aria-label={`Confirm: ${f.beneficiary_name ?? 'this person'}`}
              onClick={() => review.mutate({ id: f.id, status: 'confirmed' })}
            >
              Confirm
            </Button>
          </span>
        ),
    },
  ]

  return (
    <ListTable
      caption="Possible double benefits"
      columns={columns}
      rows={data ?? []}
      getRowId={(f) => f.id}
      loading={isLoading}
      empty={null}
    />
  )
}

export function BenefitLedgerPage() {
  const { hasPermission } = useAuth()
  if (!hasPermission('benefit.view')) return <NoAccess>You do not have permission to view deliveries</NoAccess>

  return (
    <ListPage title="Deliveries">
      <Page
        label="Deliveries"
        tabs={[
          { id: 'deliveries', label: 'Deliveries', content: <DeliveryList /> },
          { id: 'flags', label: 'Double benefits', content: <DoubleBenefits /> },
        ]}
      />
    </ListPage>
  )
}
