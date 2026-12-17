import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { DuplicateProgress } from './DuplicateProgress'
import { reportsApi } from '@/features/reports/api'
import type { DuplicateReviewReport as Report } from '@/features/reports/types'

vi.mock('@/features/reports/api', () => ({
  reportsApi: { duplicateReview: vi.fn(), exportDuplicateReview: vi.fn() },
}))

const review = reportsApi.duplicateReview as Mock
const exportReview = reportsApi.exportDuplicateReview as Mock

function report(overrides: Partial<Report> = {}): Report {
  return {
    scope: { kind: 'mda', label: 'Ministry of Health' },
    filters: {},
    totals: { surfaced: 12, exact: 4, probable: 8, decided: 7, awaiting: 4, closed_undecided: 1 },
    decisions: { new: 2, link: 3, own: 1, skip: 1 },
    waiting: [
      { key: 'recent', label: 'Under 7 days', count: 2 },
      { key: 'weeks', label: '7 to 30 days', count: 1 },
      { key: 'old', label: 'Over 30 days', count: 1 },
    ],
    median_hours_to_decide: 30,
    batches: [
      {
        id: 'b1',
        file: 'dutse-march.xlsx',
        activity: 'Cash transfer, March',
        mda: 'Ministry of Health',
        source: 'excel',
        status: 'preview_ready',
        uploaded_at: '2026-09-01T09:00:00+01:00',
        matches: 9,
        exact: 3,
        probable: 6,
        decided: 5,
        awaiting: 4,
        closed_undecided: 0,
      },
    ],
    batches_total: 1,
    computed_at: '2026-09-14T09:00:00+01:00',
    ...overrides,
  }
}

function renderReport(canExport = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter>
          <DuplicateProgress canExport={canExport} />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

/** Where the matches stand. Nothing to set up beyond when they were found and which kind. */
describe('DuplicateProgress', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    review.mockResolvedValue(report())
    exportReview.mockResolvedValue({ id: 'run-1', status: 'pending' })
  })

  it('has no group-by or measure controls — only the narrowing that matters', async () => {
    renderReport()
    await screen.findByRole('heading', { name: 'Decisions' })

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByText(/group by/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/measures/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Found from')).toBeInTheDocument()
    expect(screen.getByLabelText('All matches')).toBeInTheDocument()
  })

  it('states where the queue stands', async () => {
    renderReport()
    await screen.findByRole('heading', { name: 'Decisions' })

    const figure = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling
    expect(figure('Matches found')).toHaveTextContent('12')
    expect(figure('To decide')).toHaveTextContent('4')
    expect(figure('Upload closed first')).toHaveTextContent('1')
    expect(figure('Usual time to decide')).toHaveTextContent('30 hours')
  })

  it('names each agency to a state-wide reader, and calls nothing theirs', async () => {
    review.mockResolvedValue(report({ scope: { kind: 'state_wide', label: 'State-wide' } }))
    renderReport()

    expect(await screen.findByRole('columnheader', { name: 'Agency' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Ministry of Health' })).toBeInTheDocument()
    expect(screen.getByText('Already registered by them')).toBeInTheDocument()
    expect(screen.queryByText('Already yours')).not.toBeInTheDocument()
  })

  it('shows how long matches have waited and what was decided', async () => {
    renderReport()

    const waited = (await screen.findByRole('heading', { name: 'How long they have waited' })).closest('section')!
    expect(within(waited).getAllByText('Over 30 days').length).toBeGreaterThan(0)

    const decisions = screen.getByRole('heading', { name: 'Decisions' }).closest('section')!
    for (const label of ['New person', 'Served', 'Already yours', 'Discarded']) {
      expect(within(decisions).getAllByText(label).length).toBeGreaterThan(0)
    }
  })

  it('lists the uploads the matches came from', async () => {
    renderReport()

    const table = await screen.findByRole('table', { name: 'Uploads with matches' })
    expect(within(table).getByRole('row', { name: /dutse-march.xlsx/ })).toHaveTextContent('4')
  })

  it('narrows by band', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByRole('heading', { name: 'Decisions' })

    await user.selectOptions(screen.getByLabelText('All matches'), 'probable')

    await waitFor(() => expect(review).toHaveBeenLastCalledWith({ band: 'probable' }))
  })

  it('refuses an end date before the start date instead of asking the server', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByRole('heading', { name: 'Decisions' })

    await user.type(screen.getByLabelText('Found from'), '2026-09-10')
    await user.type(await screen.findByLabelText('Found to'), '2026-09-01')

    expect(await screen.findByText('The end date is before the start date')).toBeInTheDocument()
    expect(review).not.toHaveBeenCalledWith(expect.objectContaining({ date_to: '2026-09-01' }))
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled()
  })

  it('exports the same narrowing in the chosen format', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByRole('heading', { name: 'Decisions' })

    await user.selectOptions(screen.getByLabelText('All matches'), 'exact')
    await user.click(await screen.findByRole('button', { name: 'Export' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Export progress' }))
    await user.click(dialog.getByRole('radio', { name: 'Excel' }))
    await user.click(dialog.getByRole('button', { name: 'Export' }))

    await waitFor(() => expect(exportReview).toHaveBeenCalledWith({ band: 'exact' }, 'xlsx'))
  })

  it('offers no export without the permission', async () => {
    renderReport(false)
    await screen.findByRole('heading', { name: 'Decisions' })

    expect(screen.queryByRole('button', { name: 'Export' })).not.toBeInTheDocument()
  })

  it('says plainly when there is nothing to review', async () => {
    review.mockResolvedValue(
      report({
        totals: { surfaced: 0, exact: 0, probable: 0, decided: 0, awaiting: 0, closed_undecided: 0 },
        batches: [],
        batches_total: 0,
      }),
    )
    renderReport()

    expect(await screen.findByText(/no matches found yet/i)).toBeInTheDocument()
  })
})
