import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/Badge/Badge'
import { statusVariant } from '@/components/Badge/statusVariant'
import { Button } from '@/components/Button/Button'
import { Blank, ListTable, LoadError, Muted, NoAccess, Segmented, SelectionBar, TwoLine } from '@/components/Console'
import type { Column } from '@/components/DataTable/DataTable'
import { TextareaField } from '@/components/Field/TextareaField'
import { Modal } from '@/components/Modal/Modal'
import { useToast } from '@/components/Toast/ToastProvider'
import { ListPage } from '@/features/console/Detail'
import { useWorkspaceIdentity } from '@/features/mda/workspaceIdentity'
import { useAuth } from '@/lib/auth/AuthProvider'
import { formatDay } from '@/lib/utils/datetime'
import { plural } from '@/lib/utils/text'
import { ApiError } from '@/types/api'
import { SERVICE_STATUS_LABELS } from './constants'
import { useDecideServiceRequest, useServiceInbox, useServiceOutbox } from './hooks'
import type { ServiceRequest } from './types'
import layout from '@/features/shared/formLayout.module.css'
import styles from '@/features/console/console.module.css'

const nameOf = (request: ServiceRequest) => request.beneficiary_name ?? 'Name not available'

function AnswerBadge({ status }: { status: ServiceRequest['status'] }) {
  return <Badge variant={statusVariant(`service_request.${status}`)}>{SERVICE_STATUS_LABELS[status]}</Badge>
}

/** Who is asking, named when the requests all come from one agency. */
function askedBy(requests: ServiceRequest[]): string {
  const names = [...new Set(requests.map((request) => request.from_mda?.name ?? 'Another agency'))]
  return names.length === 1 ? names[0] : `${names.length} agencies`
}

/* ------------------------------------------------------------------ deciding */

/**
 * Accept or decline one request or many. Accepting opens another organisation's read access
 * to each full record, so it always asks first, and every answer is saved and audited on its
 * own: one that fails keeps its row in the list.
 */
function DecideDialog({
  requests,
  accept,
  onDone,
  onCancel,
}: {
  requests: ServiceRequest[]
  accept: boolean
  /** The ids that could not be saved. */
  onDone: (failed: string[]) => void
  onCancel: () => void
}) {
  const toast = useToast()
  const identity = useWorkspaceIdentity()
  const decide = useDecideServiceRequest({ silent: true })
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const many = requests.length > 1

  async function save() {
    const note = reason.trim()
    if (!accept && note === '') return setError('Give a reason. They will see it')
    setError(null)

    const failed: string[] = []
    let refusal = 'Could not save your answer. Please try again'
    for (const [index, request] of requests.entries()) {
      setDone(index)
      try {
        await decide.mutateAsync({ id: request.id, accept, reason: note || undefined })
      } catch (failure) {
        failed.push(request.id)
        if (failure instanceof ApiError) refusal = failure.message
      }
    }
    setDone(null)

    const saved = requests.length - failed.length
    if (!many && failed.length > 0) return setError(refusal)
    if (failed.length > 0) {
      toast.error(`${saved} of ${requests.length} saved`, 'The rest are still selected. Please try again')
    } else {
      toast.success(`${plural(saved, 'request')} ${accept ? 'accepted' : 'declined'}`)
    }
    onDone(failed)
  }

  return (
    <Modal
      open
      onClose={onCancel}
      title={
        many
          ? `${accept ? 'Accept' : 'Decline'} ${requests.length} requests?`
          : `${accept ? 'Accept' : 'Decline'} the request for ${nameOf(requests[0])}?`
      }
      footer={
        <>
          <Button variant="tertiary" onClick={onCancel} disabled={done !== null}>
            Cancel
          </Button>
          <Button variant={accept ? 'primary' : 'danger'} onClick={() => void save()} loading={done !== null}>
            {done !== null && many ? `Saving ${done + 1} of ${requests.length}` : accept ? 'Accept' : 'Decline'}
          </Button>
        </>
      }
    >
      <div className={layout.form}>
        {!many && requests[0].reason && (
          <p>
            <strong>{askedBy(requests)}:</strong> {requests[0].reason}
          </p>
        )}
        <p>
          {accept
            ? `${askedBy(requests)} will see the full record and can deliver to ${many ? 'these people' : 'this person'}. The ${many ? 'records stay' : 'record stays'} with your ${identity.org}.`
            : `${askedBy(requests)} will not see the ${many ? 'records' : 'record'}.`}
        </p>
        {error && (
          <p className={layout.alert} role="alert">
            {error}
          </p>
        )}
        <TextareaField
          label={accept ? 'Note (optional)' : 'Reason'}
          required={!accept}
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
    </Modal>
  )
}

/* --------------------------------------------------------------------- lists */

type View = 'waiting' | 'answered' | 'sent'

/** Requests from other organisations to serve this one's people, and its own to others. */
export function ServiceRequestList() {
  const { hasPermission } = useAuth()
  const identity = useWorkspaceIdentity()
  const canDecide = hasPermission('beneficiary.approve')
  const inbox = useServiceInbox()
  const outbox = useServiceOutbox()

  const [view, setView] = useState<View>('waiting')
  const [selected, setSelected] = useState<string[]>([])
  const [deciding, setDeciding] = useState<{ requests: ServiceRequest[]; accept: boolean } | null>(null)

  const waiting = (inbox.data ?? []).filter((request) => request.status === 'pending')
  // Read from the live list: one answered in another tab must not be answered again.
  const ticked = waiting.filter((request) => selected.includes(request.id))
  const source = view === 'sent' ? outbox : inbox
  const rows =
    view === 'sent'
      ? (outbox.data ?? [])
      : view === 'waiting'
        ? waiting
        : (inbox.data ?? []).filter((request) => request.status !== 'pending')

  const person: Column<ServiceRequest> = { key: 'person', header: 'Person', render: (r) => <strong>{nameOf(r)}</strong> }
  const asker: Column<ServiceRequest> = {
    key: 'asker',
    header: 'Asked by',
    render: (r) => r.from_mda?.name ?? <Muted>Not available</Muted>,
  }
  const asked: Column<ServiceRequest> = { key: 'asked', header: 'Asked', render: (r) => formatDay(r.created_at) }
  const answered: Column<ServiceRequest> = {
    key: 'answered',
    header: 'Answered',
    render: (r) => (r.decided_at ? formatDay(r.decided_at) : <Muted>Waiting</Muted>),
  }
  const select: Column<ServiceRequest> = {
    key: 'select',
    header: 'Select',
    render: (r) => (
      <input
        type="checkbox"
        aria-label={`Select ${nameOf(r)}`}
        checked={selected.includes(r.id)}
        onChange={(event) =>
          setSelected(event.target.checked ? [...selected, r.id] : selected.filter((id) => id !== r.id))
        }
      />
    ),
  }
  const decide: Column<ServiceRequest> = {
    key: 'actions',
    header: '',
    align: 'right',
    render: (r) => (
      <span className={styles.actions}>
        <Button
          size="sm"
          variant="tertiary"
          aria-label={`Decline ${nameOf(r)}`}
          onClick={() => setDeciding({ requests: [r], accept: false })}
        >
          Decline
        </Button>
        <Button size="sm" aria-label={`Accept ${nameOf(r)}`} onClick={() => setDeciding({ requests: [r], accept: true })}>
          Accept
        </Button>
      </span>
    ),
  }

  const columns: Record<View, Column<ServiceRequest>[]> = {
    waiting: [
      ...(canDecide ? [select] : []),
      person,
      asker,
      { key: 'reason', header: 'Reason', render: (r) => r.reason ?? <Muted>Not given</Muted> },
      asked,
      ...(canDecide ? [decide] : []),
    ],
    answered: [
      person,
      asker,
      answered,
      {
        key: 'answer',
        header: 'Answer',
        render: (r) => <TwoLine main={<AnswerBadge status={r.status} />} sub={r.decision_reason} />,
      },
    ],
    sent: [
      person,
      { key: 'owner', header: 'Record belongs to', render: (r) => r.owner_mda?.name ?? <Muted>Not available</Muted> },
      asked,
      answered,
      {
        key: 'answer',
        header: 'Answer',
        render: (r) => (
          <TwoLine
            main={<AnswerBadge status={r.status} />}
            sub={
              r.status === 'declined' && (
                <>
                  {r.decision_reason}{' '}
                  {hasPermission('referral.create') && (
                    <Link to="/referrals" className={styles.link}>
                      Refer them instead
                    </Link>
                  )}
                </>
              )
            }
          />
        ),
      },
    ],
  }

  const words: Record<View, { caption: string; empty: string }> = {
    waiting: { caption: 'Requests to answer', empty: 'No requests to answer' },
    answered: { caption: 'Answered requests', empty: 'No requests answered yet' },
    sent: { caption: 'Requests from you', empty: 'You have not asked to serve anyone yet' },
  }

  return (
    <>
      <Segmented
        label="Requests"
        value={view}
        onChange={setView}
        options={[
          { value: 'waiting', label: 'To answer', count: waiting.length },
          { value: 'answered', label: 'Answered' },
          { value: 'sent', label: 'From you' },
        ]}
      />

      {!source.isLoading && !source.data ? (
        <LoadError what="requests" onRetry={() => void source.refetch()} />
      ) : (
        <ListTable
          key={view}
          caption={words[view].caption}
          columns={columns[view]}
          rows={rows}
          getRowId={(r) => r.id}
          loading={source.isLoading}
          search={{ label: 'Search by name', text: nameOf }}
          empty={<Blank icon={ShieldCheck} title={words[view].empty} />}
        />
      )}

      {view === 'waiting' && !canDecide && waiting.length > 0 && (
        <p className={`${styles.note} ${styles.below}`}>An administrator in your {identity.org} answers these</p>
      )}

      {view === 'waiting' && (
        <SelectionBar
          count={ticked.length}
          onClear={() => setSelected([])}
          onAll={
            ticked.length < waiting.length
              ? { label: `Select all ${waiting.length}`, select: () => setSelected(waiting.map((r) => r.id)) }
              : undefined
          }
        >
          <Button size="sm" variant="tertiary" onClick={() => setDeciding({ requests: ticked, accept: false })}>
            Decline selected
          </Button>
          <Button size="sm" onClick={() => setDeciding({ requests: ticked, accept: true })}>
            Accept selected
          </Button>
        </SelectionBar>
      )}

      {deciding && (
        <DecideDialog
          {...deciding}
          onCancel={() => setDeciding(null)}
          onDone={(failed) => {
            setSelected(failed)
            setDeciding(null)
          }}
        />
      )}
    </>
  )
}

export function ServiceRequestsPage() {
  const { hasPermission } = useAuth()
  if (!hasPermission('beneficiary.view')) return <NoAccess>You do not have permission to view requests to serve</NoAccess>

  return (
    <ListPage title="Requests to serve">
      <ServiceRequestList />
    </ListPage>
  )
}
