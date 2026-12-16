import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MdaReportsPage } from './MdaReportsPage'
import { reportsApi } from '@/features/reports/api'
import type { AdHocDataset } from '@/features/reports/types'

/*
 * Mocked at the SOURCE: the reports api. The page owns no endpoint, so if it ever grew its
 * own the assertions below would stop seeing these calls.
 */
vi.mock('@/features/reports/api', () => ({
  reportsApi: {
    datasets: vi.fn(),
    catalogue: vi.fn(),
    preview: vi.fn(),
    exportAdHoc: vi.fn(),
    generate: vi.fn(),
    runs: vi.fn(),
    run: vi.fn(),
    download: vi.fn(),
    saveDefinition: vi.fn(),
    schedules: vi.fn(),
    createSchedule: vi.fn(),
    updateSchedule: vi.fn(),
    deleteSchedule: vi.fn(),
    segmentDimensions: vi.fn(),
    segmentPreview: vi.fn(),
    exportSegment: vi.fn(),
    registerProfile: vi.fn(),
    monthlyProject: vi.fn(),
  },
}))
// The Dashboard tab has its own tests; here it only needs to stay quiet.
vi.mock('@/features/dashboard/api', () => ({
  dashboardApi: { get: vi.fn(() => new Promise(() => {})), opsMetrics: vi.fn(), export: vi.fn() },
  filterParams: () => ({}),
}))
vi.mock('@/features/dashboard/BandChoroplethMap', () => ({ BandChoroplethMap: () => null }))

const perms = { value: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { name: 'Amina', role: { key: 'mda_admin', name: 'MDA Admin' }, mda: { id: 'm1', name: 'Ministry of Health' } },
    hasPermission: (p: string) => perms.value.includes(p),
  }),
}))

const datasets = reportsApi.datasets as Mock
const preview = reportsApi.preview as Mock
const exportAdHoc = reportsApi.exportAdHoc as Mock
const runs = reportsApi.runs as Mock
const schedules = reportsApi.schedules as Mock
const segmentDimensions = reportsApi.segmentDimensions as Mock
const exportSegment = reportsApi.exportSegment as Mock
const registerProfile = reportsApi.registerProfile as Mock
const monthlyProject = reportsApi.monthlyProject as Mock

const dataset = (key: string, label: string, admin = false): AdHocDataset => ({
  key,
  label,
  admin,
  dimensions: [
    { key: 'programme', label: 'Programme' },
    { key: 'lga', label: 'LGA' },
  ],
  measures: [{ key: 'count', label: 'Count' }],
  filters: ['mda_id', 'lga'],
})

/**
 * Exactly what the server releases to an MDA scope: the delivery datasets plus
 * `duplicates` (the `mda_scopable` exception), and NOT users/audit/organizations.
 */
const MDA_DATASETS: AdHocDataset[] = [
  dataset('benefits', 'Benefits delivered'),
  dataset('beneficiaries', 'Beneficiaries'),
  dataset('activities', 'Activities'),
  dataset('referrals', 'Referrals'),
  dataset('duplicates', 'Duplicate review', true),
]

/** The gate here is a PERMISSION, not a role: an administrator can withhold either one. */
const AGGREGATE_ONLY = ['reporting.view', 'reporting.export']

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <MdaReportsPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

/** The page renders its header before the datasets land; anchor on a tab instead. */
const ready = () => screen.findByRole('tab', { name: 'Dashboard' })

async function openTab(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('tab', { name }))
  return screen.getByRole('tabpanel')
}

/**
 * The aggregate builder now sits behind the subject picker on one merged tab: an
 * officer names WHAT they are reporting on, and the matching builder follows.
 */
async function openDatasetBuilder(user: ReturnType<typeof userEvent.setup>, dataset: string) {
  const panel = await openTab(user, 'Build a report')
  await user.selectOptions(within(panel).getByLabelText('Report on'), dataset)
  return panel
}

describe('MDA console — Reports', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    perms.value = AGGREGATE_ONLY
    datasets.mockResolvedValue(MDA_DATASETS)
    runs.mockResolvedValue({ items: [], pagination: { page: 1, per_page: 20, total: 0, total_pages: 1 } })
    schedules.mockResolvedValue([])
    segmentDimensions.mockResolvedValue({
      dimensions: [],
      tier: 'rows',
      reveal_pii: false,
      cell_size_guard: false,
      minimum_cell_size: 5,
    })
    exportSegment.mockResolvedValue({ id: 'run-1', status: 'pending' })
    registerProfile.mockResolvedValue({ id: 'run-2', status: 'pending' })
  })

  /* ------------------------------------------------------------ the six types */

  /**
   * The report subjects come from the SERVER, not a list in this file.
   *
   * They used to be a grid of cards on their own "Report types" tab, which had drifted:
   * two cards ("Programme", "Benefit") pointed at the same `benefits` dataset, and it
   * omitted grievances entirely. That tab is gone and the subjects are now the options
   * of the builder's own subject picker — one list, rendered from what
   * `/reports/adhoc/datasets` returns, so it cannot drift from what the engine offers.
   */
  async function subjectPicker(user: ReturnType<typeof userEvent.setup>) {
    const panel = await openTab(user, 'Build a report')
    return within(panel).getByLabelText('Report on') as HTMLSelectElement
  }

  it('offers the report subjects the server released', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const picker = await subjectPicker(user)
    for (const label of ['People in the registry', 'Benefits delivered', 'Activities', 'Referrals']) {
      expect(within(picker).getByRole('option', { name: label })).toBeInTheDocument()
    }
  })

  it('does not offer the registry dataset that "People in the registry" already answers', async () => {
    // `beneficiaries` grouped the registry by LGA, ward, status and source. The People
    // builder filters and breaks down by all of those and more, and its export carries
    // the counts as a summary — a second door onto the same people is not a choice.
    const user = userEvent.setup()
    renderPage()
    await ready()

    const picker = await subjectPicker(user)
    expect(within(picker).queryByRole('option', { name: 'Beneficiaries' })).not.toBeInTheDocument()
    expect(within(picker).getByRole('option', { name: 'People in the registry' })).toBeInTheDocument()
  })

  it('leaves out duplicates, which have their own Progress tab', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const picker = await subjectPicker(user)
    expect(within(picker).queryByRole('option', { name: 'Duplicate review' })).not.toBeInTheDocument()
  })

  /**
   * "People in the register" is one act with no parameters: a PDF of charts covering the
   * whole scope. The filters, the breakdown picker and the format select were removed
   * because the only question the subject answers has no options — and their absence is
   * asserted, so they cannot quietly return.
   */
  it('offers one PDF of the whole register, with nothing to configure', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const panel = await openTab(user, 'Build a report')

    await user.click(await within(panel).findByRole('button', { name: 'Create PDF' }))
    await waitFor(() => expect(registerProfile).toHaveBeenCalledTimes(1))

    // Nothing to compose beforehand, and no rows produced.
    expect(within(panel).queryByLabelText('Export as')).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText('Break down by')).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Run report' })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Add filter' })).not.toBeInTheDocument()
    expect(exportSegment).not.toHaveBeenCalled()
  })

  /* --------------------------------------------------- monthly project report */

  it('generates a monthly project report for a chosen month', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const panel = await openTab(user, 'Monthly report')

    const month = within(panel).getByLabelText('Month') as HTMLSelectElement
    const chosen = month.value
    await user.click(within(panel).getByRole('button', { name: 'Create report' }))

    await waitFor(() => expect(monthlyProject).toHaveBeenCalledTimes(1))

    // Sent as a year/month pair, not a formatted string the server would have to parse.
    const [year, monthNumber] = chosen.split('-').map(Number)
    expect(monthlyProject).toHaveBeenCalledWith({ year, month: monthNumber })
  })

  it('never offers the month still in progress', async () => {
    // A part-month against a full one makes every project look like it is collapsing,
    // so the current month is absent from the list rather than disabled in it.
    const user = userEvent.setup()
    renderPage()
    await ready()

    const panel = await openTab(user, 'Monthly report')
    const options = within(panel)
      .getAllByRole('option')
      .map((o) => o.textContent ?? '')

    const now = new Date()
    const thisMonth = now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    expect(options).not.toContain(thisMonth)

    // And it opens on the month that just ended.
    const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    expect(options[0]).toBe(previous.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))
  })

  it('offers no format choice on the monthly report', async () => {
    // Charts plus a per-project traffic light; a CSV of that is a grid with none of the
    // reading. Same reasoning as "People in the register".
    const user = userEvent.setup()
    renderPage()
    await ready()

    const panel = await openTab(user, 'Monthly report')

    expect(within(panel).queryByLabelText('Export as')).not.toBeInTheDocument()
    expect(within(panel).queryByLabelText('Format')).not.toBeInTheDocument()
  })

  it('lists a dataset the old hardcoded set left out', async () => {
    // Grievances are `coordination` data, which every non-Partner scope includes — so an
    // MDA may report on them, and the picker says so.
    datasets.mockResolvedValue([...MDA_DATASETS, dataset('grievances', 'Grievances')])
    const user = userEvent.setup()
    renderPage()
    await ready()

    const picker = await subjectPicker(user)
    expect(within(picker).getByRole('option', { name: 'Grievances' })).toBeInTheDocument()
  })

  it('simply omits a dataset the server did not release', async () => {
    // No dead entry claiming "not available to your account" — if the scope does not
    // admit it, it is not a subject this MDA has.
    datasets.mockResolvedValue(MDA_DATASETS.filter((d) => d.key !== 'referrals'))
    const user = userEvent.setup()
    renderPage()
    await ready()

    const picker = await subjectPicker(user)
    expect(within(picker).queryByRole('option', { name: 'Referrals' })).not.toBeInTheDocument()
    expect(within(picker).getByRole('option', { name: 'Benefits delivered' })).toBeInTheDocument()
  })

  it('names the dimensions a dataset can be grouped by', async () => {
    // The operative information for building a report, shown once a subject is chosen.
    const user = userEvent.setup()
    renderPage()
    await ready()

    const builder = await openDatasetBuilder(user, 'benefits')
    expect(within(builder).getByRole('checkbox', { name: 'Programme' })).toBeInTheDocument()
  })
  /* --------------------------------------------------------------- engine reuse */

  it('previews and exports through the shared engine', async () => {
    preview.mockResolvedValue({
      title: 'Benefits delivered by programme',
      columns: [{ label: 'Programme', numeric: false }, { label: 'Count', numeric: true }],
      rows: [['Cash Transfer', '2']],
      row_count: 1,
      truncated: false,
      scope: { kind: 'mda', label: 'Ministry of Health' },
    })
    exportAdHoc.mockResolvedValue({ id: 'run-1', status: 'queued' })
    const user = userEvent.setup()
    renderPage()
    await ready()

    const builder = await openDatasetBuilder(user, 'activities')
    await user.click(within(builder).getByRole('checkbox', { name: 'Count' }))
    await user.click(within(builder).getByRole('button', { name: 'Preview' }))
    await waitFor(() => expect(preview).toHaveBeenCalledWith(expect.objectContaining({ dataset: 'activities' })))

    await user.click(screen.getByRole('button', { name: 'Export' }))
    await waitFor(() => expect(exportAdHoc).toHaveBeenCalled())
  })

  it('shows the scope the engine reported on the preview', async () => {
    preview.mockResolvedValue({
      title: 'Benefits delivered by programme',
      columns: [{ label: 'Programme', numeric: false }],
      rows: [['Cash Transfer']],
      row_count: 1,
      truncated: false,
      scope: { kind: 'mda', label: 'Ministry of Health' },
    })
    const user = userEvent.setup()
    renderPage()
    await ready()

    const builder = await openDatasetBuilder(user, 'benefits')
    await user.click(within(builder).getByRole('checkbox', { name: 'Count' }))
    await user.click(within(builder).getByRole('button', { name: 'Preview' }))

    // The server's own scope label — the page never asserts a scope of its own.
    expect(await screen.findByText(/Ministry of Health/)).toBeInTheDocument()
  })

  it('lists finished files and schedules under Exports', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, 'Exports')
    await waitFor(() => expect(schedules).toHaveBeenCalled())
    await waitFor(() => expect(runs).toHaveBeenCalled())
  })

  it('offers CSV, Excel and PDF from the shared exporter registry', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const builder = await openDatasetBuilder(user, 'benefits')
    const format = within(builder).getByLabelText('Format')
    for (const label of ['CSV', 'Excel', 'PDF']) {
      expect(within(format).getByRole('option', { name: label })).toBeInTheDocument()
    }
  })

  /* ------------------------------------------------------ the export matrix */

  it('never offers the list of people here, whatever the reader holds', async () => {
    // Files with personal records come from Beneficiaries alone, under their own permission.
    perms.value = [...AGGREGATE_ONLY, 'beneficiary.export']
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, 'Exports')
    await openTab(user, 'Build a report')
    expect(await screen.findByRole('button', { name: 'Create PDF' })).toBeInTheDocument()
    expect(exportSegment).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /^Export/ })).not.toBeInTheDocument()
  })

  it('needs only the reporting permission to build a summary', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const builder = await openDatasetBuilder(user, 'benefits')
    expect(within(builder).getByRole('button', { name: 'Export' })).toBeInTheDocument()
  })

  it('leaves out the tabs that make files without reporting.export', async () => {
    perms.value = ['reporting.view']
    renderPage()
    await ready()

    expect(screen.queryByRole('tab', { name: 'Build a report' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Monthly report' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Exports' })).toBeInTheDocument()
  })

  it('refuses the module without reporting.view', async () => {
    perms.value = []
    renderPage()

    expect(await screen.findByText(/do not have permission to view reports/i)).toBeInTheDocument()
    expect(datasets).not.toHaveBeenCalled()
  })


})
