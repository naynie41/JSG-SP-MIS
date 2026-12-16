import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { GrievanceDeskPage } from './GrievanceDeskPage'
import { grievanceApi } from './api'

vi.mock('./api', () => ({
  grievanceApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), assign: vi.fn(), act: vi.fn() },
}))
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { mda: { id: 'mda-1' } }, hasPermission: () => true }),
}))

const list = grievanceApi.list as Mock
const create = grievanceApi.create as Mock

function renderDesk(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('GrievanceDeskPage (queue + logging)', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the queue with a status badge and flags overdue grievances', async () => {
    list.mockResolvedValue({
      items: [
        {
          id: 'g-1', handling_mda_id: 'mda-1', beneficiary_id: 'ben-123', beneficiary_name: 'Amina Bello', category: 'payment', channel: 'walk_in',
          description: 'No payment', status: 'open', assignee_user_id: null, resolution_notes: null, submitted_by: 'u-1',
          escalation_level: 2, sla_breached_at: '2026-07-06T00:00:00Z',
          timeline: { created_at: '2026-07-01T00:00:00Z', assigned_at: null, started_at: null, resolved_at: null, closed_at: null },
        },
      ],
    })

    renderDesk(<GrievanceDeskPage />)

    // The person is named, never shown as an id.
    const row = (await screen.findByText('Amina Bello')).closest('tr')!
    expect(row).toHaveTextContent('No payment')
    expect(row).toHaveTextContent('Open')
    // Past its time limit (FR-GRM-03).
    expect(row).toHaveTextContent('Overdue')
  })

  it('logs a new grievance on behalf of a beneficiary', async () => {
    list.mockResolvedValue({ items: [] })
    create.mockResolvedValue({ id: 'g-2', status: 'open' })
    const user = userEvent.setup()

    renderDesk(<GrievanceDeskPage />)
    await user.click((await screen.findAllByRole('button', { name: 'Log grievance' }))[0]!)
    expect(await screen.findByRole('dialog', { name: 'Log grievance' })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('What happened'), { target: { value: 'Did not receive cash transfer' } })

    await user.click(screen.getByRole('button', { name: 'Save grievance' }))

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        category: 'payment',
        channel: 'walk_in',
        beneficiary_id: undefined,
        description: 'Did not receive cash transfer',
      }),
    )
  })
})
