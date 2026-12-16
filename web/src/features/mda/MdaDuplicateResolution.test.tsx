import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MdaDuplicateResolutionPage } from './MdaDuplicateResolutionPage'
import { importApi } from '@/features/registry/api'
import type { ImportBatch, ImportRow } from '@/features/registry/types'

/*
 * Mocked at the SOURCE module, so these tests are evidence of reuse: the module has no
 * endpoint of its own, and if it grew one these mocks would stop being called.
 */
vi.mock('@/features/registry/api', () => ({
  beneficiaryApi: { list: vi.fn(), get: vi.fn(), update: vi.fn(), remove: vi.fn(), lookup: vi.fn(), search: vi.fn(), export: vi.fn() },
  serviceRequestApi: { create: vi.fn(), inbox: vi.fn(), outbox: vi.fn(), forActivity: vi.fn(), accept: vi.fn(), decline: vi.fn() },
  matchingApi: { config: vi.fn(), versions: vi.fn(), publish: vi.fn() },
  householdApi: { list: vi.fn(), get: vi.fn() },
  importApi: { list: vi.fn(), get: vi.fn(), upload: vi.fn(), confirm: vi.fn(), resolveRow: vi.fn(), duplicates: vi.fn() },
  documentApi: { list: vi.fn(), upload: vi.fn(), remove: vi.fn() },
}))

const auth = { perms: [] as string[] }
vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { name: 'Amina', role: { key: 'mda_admin', name: 'MDA Admin' }, mda: { id: 'm1', name: 'Ministry of Health' } },
    hasPermission: (p: string) => auth.perms.includes(p),
  }),
}))

const listImports = importApi.list as Mock
const getImport = importApi.get as Mock
const duplicates = importApi.duplicates as Mock
const resolveRow = importApi.resolveRow as Mock

const OFFICER = ['beneficiary.view', 'beneficiary.create', 'beneficiary-lookup.view']

function row(overrides: Partial<ImportRow> & { row_number: number }): ImportRow {
  return {
    original_record_id: null,
    is_valid: true,
    errors: [],
    beneficiary_id: null,
    resolution: null,
    resolution_note: null,
    resolved_beneficiary_id: null,
    resolved_at: null,
    match: { band: 'none', candidates: [] },
    preview: {
      first_name: 'Aisha', last_name: 'Bello', nin: '*******8901', bvn: null,
      phone: '08030000001', date_of_birth: '1990-01-01', gender: 'female', lga: 'dutse', ward: null,
    },
    ...overrides,
  }
}

const registryCandidate = (band: 'exact' | 'probable', stage: 'deterministic' | 'fuzzy') => ({
  type: 'registry' as const,
  band,
  score: band === 'exact' ? 1 : 0.86,
  matched_fields: band === 'exact' ? ['nin'] : ['last_name', 'date_of_birth'],
  comparison: [],
  stage,
  // The full reveal contract — BeneficiaryRevealPresenter always emits every field,
  // including the (possibly empty) programmes and benefits sections.
  reveal: {
    id: 'ben-existing',
    full_name: 'Aisha Bello',
    owner_mda: { id: 'm2', name: 'Ministry of Education' },
    registration_source: 'excel',
    registration_date: '2026-01-05',
    lga: 'dutse',
    ward: null,
    status: 'active',
    programmes: [],
    benefits: { summary: null, items: [] },
  },
})

/** An EXACT match: matched on a unique identifier, definitively the same person. */
const EXACT_ROW = row({
  row_number: 1,
  match: { band: 'exact', candidates: [registryCandidate('exact', 'deterministic')] },
})
/** A PROBABLE match: fuzzy, genuinely uncertain. */
const PROBABLE_ROW = row({
  row_number: 2,
  preview: { ...row({ row_number: 2 }).preview, first_name: 'Musa', last_name: 'Sani' },
  match: { band: 'probable', candidates: [registryCandidate('probable', 'fuzzy')] },
})
/** Not flagged at all — must never appear in this module. */
const CLEAN_ROW = row({
  row_number: 3,
  preview: { ...row({ row_number: 3 }).preview, first_name: 'Halima', last_name: 'Yusuf' },
})
/** A probable match already decided. */
const DECIDED_ROW = row({
  row_number: 4,
  preview: { ...row({ row_number: 4 }).preview, first_name: 'Ibrahim', last_name: 'Danjuma' },
  match: { band: 'probable', candidates: [registryCandidate('probable', 'fuzzy')] },
  resolution: 'link',
  resolved_beneficiary_id: 'ben-existing',
  resolved_at: '2026-08-01T10:30:00+01:00',
})

function batch(overrides: Partial<ImportBatch> = {}): ImportBatch {
  return {
    id: 'ib1', owner_mda_id: 'm1', uploaded_by: 'u1',
    original_filename: 'dutse-q1.csv', source: 'csv', activity_id: 'a1',
    draft_activity_name: null, draft_target_beneficiaries: null, target_mismatch: false,
    status: 'preview_ready',
    summary: { total_rows: 4, valid_rows: 4, invalid_rows: 0, committed_rows: 0, served_rows: 0, skipped_rows: 0 },
    error: null,
    matching_thresholds: { review: 0.75, auto_accept: 0.95 },
    rows: [EXACT_ROW, PROBABLE_ROW, CLEAN_ROW, DECIDED_ROW],
    created_at: '2026-07-30T09:00:00+01:00',
    updated_at: null,
    ...overrides,
  } as ImportBatch
}

/**
 * The queue's shape: flagged rows with their batch attached, plus scope-wide counts.
 *
 * The page used to assemble this in the browser from whole batches. It now asks the
 * server for the band and state it wants, so the fixture answers per query rather than
 * handing over a corpus to filter.
 */
function queuePage(rows: ImportRow[], base: ImportBatch = batch()) {
  const stub = {
    id: base.id,
    original_filename: base.original_filename,
    status: base.status,
    matching_thresholds: base.matching_thresholds,
  }
  const exact = rows.filter((r) => r.match.band === 'exact')
  const probable = rows.filter((r) => r.match.band === 'probable')
  const awaiting = (list: ImportRow[]) =>
    base.status === 'preview_ready' ? list.filter((r) => !r.resolution).length : 0

  return {
    items: rows.map((r) => ({ ...r, batch: stub })),
    counts: {
      exact: { awaiting: awaiting(exact), total: exact.length },
      probable: { awaiting: awaiting(probable), total: probable.length },
    },
    pagination: { page: 1, per_page: 25, total: rows.length, total_pages: 1 },
  }
}

/** Serve the queue per band/state, the way the endpoint does. */
function serveQueue(rows: ImportRow[], base: ImportBatch = batch()) {
  duplicates.mockImplementation((q: { band?: string; state?: string } = {}) => {
    const all = queuePage(rows, base)
    const banded = rows.filter((r) => (q.band ? r.match.band === q.band : true))
    // Mirrors the endpoint: "awaiting" means DECIDABLE, so a committed batch is history.
    const decidable = base.status === 'preview_ready'
    const stateFiltered = banded.filter((r) =>
      q.state === 'decided'
        ? r.resolution !== null
        : q.state === 'all'
          ? true
          : r.resolution === null && decidable,
    )
    return Promise.resolve({
      ...queuePage(stateFiltered, base),
      counts: all.counts,
    })
  })
}
const page = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 25, total: items.length, total_pages: 1 } })

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/mda/duplicate-resolution']}>
          <Routes>
            <Route path="/mda/duplicate-resolution" element={<MdaDuplicateResolutionPage />} />
            <Route path="/imports/:id/adjudicate" element={<div>Adjudication queue</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

/**
 * Wait for the module to finish loading, anchored on a TAB.
 *
 * The page header renders outside the loading branch, so awaiting the `<h1>` proves only
 * that the component mounted — the tabs appear one request later. Anchoring on
 * something that exists only after the data arrives is what makes the synchronous
 * assertions that follow meaningful.
 */
const ready = () => screen.findByRole('tab', { name: /Already registered/ })

/** Open a tab and return its panel. */
async function openTab(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(await screen.findByRole('tab', { name }))
  return screen.getByRole('tabpanel')
}

describe('MDA console — Duplicate Resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.perms = OFFICER
    listImports.mockResolvedValue(page([batch()]))
    getImport.mockResolvedValue(batch())
    serveQueue([EXACT_ROW, PROBABLE_ROW, CLEAN_ROW, DECIDED_ROW])
  })

  /* --------------------------------------------------------------- the two queues */

  /**
   * One tab per KIND of decision, not per stage of one.
   *
   * "Pending reviews", "Duplicate decisions" and "Match history" were three more tabs
   * over the same rows: history was exactly Exact + Possible combined, and a single row
   * could appear in three tabs at once. Decision state is a filter inside a band now, so
   * the tabs answer "what am I being asked?" and the filter answers "has it been
   * answered yet?".
   */
  it('offers one tab per kind of match, and no tab that merely re-slices them', async () => {
    renderPage()
    await ready()

    for (const name of [/Already registered/, /Possible matches/]) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument()
    }
    for (const gone of [/Pending reviews/, /Duplicate decisions/, /Match history/]) {
      expect(screen.queryByRole('tab', { name: gone })).not.toBeInTheDocument()
    }
  })

  it('counts the work outstanding on a tab, not the total', async () => {
    // A tab reading 45 when all 45 are decided sends someone looking for nothing.
    renderPage()
    await ready()

    const exactTab = screen.getByRole('tab', { name: /Already registered/ })
    await waitFor(() => expect(exactTab).toHaveTextContent(/^Already registered1$/))
  })

  it('reads the whole queue from one paginated endpoint, not a fan-out over batches', async () => {
    // It used to fetch page one of BATCHES and then one detail request per batch, so the
    // module for clearing a backlog could only ever see the first page of it.
    renderPage()
    await ready()

    await waitFor(() => expect(duplicates).toHaveBeenCalled())
    expect(listImports).not.toHaveBeenCalled()
    expect(getImport).not.toHaveBeenCalled()
  })

  it('asks the server for the band and state on screen', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    await waitFor(() =>
      expect(duplicates).toHaveBeenCalledWith(expect.objectContaining({ band: 'exact', state: 'awaiting' })),
    )

    await openTab(user, /Possible matches/)
    await waitFor(() =>
      expect(duplicates).toHaveBeenCalledWith(expect.objectContaining({ band: 'probable' })),
    )
  })

  it('pages through a backlog larger than one screen', async () => {
    // The module could previously only ever reach the first page of import BATCHES, so
    // undecided matches in older files were unreachable from the page meant to clear
    // them — with nothing on screen saying so.
    duplicates.mockImplementation((q: { page?: number } = {}) =>
      Promise.resolve({
        items: [{ ...EXACT_ROW, row_number: q.page === 2 ? 99 : 1, batch: { id: 'ib1', original_filename: 'dutse-q1.csv', status: 'preview_ready', matching_thresholds: null } }],
        counts: { exact: { awaiting: 60, total: 60 }, probable: { awaiting: 0, total: 0 } },
        pagination: { page: q.page ?? 1, per_page: 25, total: 60, total_pages: 3 },
      }),
    )
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    expect(await within(exact).findByText('1–25 of 60')).toBeInTheDocument()

    await user.click(within(exact).getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(duplicates).toHaveBeenCalledWith(expect.objectContaining({ page: 2 })))
  })

  it('counts the whole backlog on the tab, not the page in hand', async () => {
    // The count used to be computed from whatever had been fetched, so a tab could read
    // 4 while forty sat unreachable behind it.
    duplicates.mockResolvedValue({
      items: [],
      counts: { exact: { awaiting: 60, total: 60 }, probable: { awaiting: 0, total: 0 } },
      pagination: { page: 1, per_page: 25, total: 60, total_pages: 3 },
    })
    renderPage()
    await ready()

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /Already registered/ })).toHaveTextContent('60'),
    )
  })
  it('separates exact from possible', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    expect(await within(exact).findByRole('button', { name: 'Decide Aisha Bello' })).toBeInTheDocument()
    expect(within(exact).queryByRole('button', { name: 'Decide Musa Sani' })).not.toBeInTheDocument()

    const possible = await openTab(user, /Possible matches/)
    expect(await within(possible).findByRole('button', { name: 'Decide Musa Sani' })).toBeInTheDocument()
    expect(within(possible).queryByRole('button', { name: 'Decide Aisha Bello' })).not.toBeInTheDocument()
  })

  /* ------------------------------------------- FR-DUP-09: the adjudication gate */

  it('offers discard-or-serve on an EXACT match and NO same-person adjudication', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    await user.click(await within(exact).findByRole('button', { name: /^Decide /i }))

    // Both discard-or-serve choices are present…
    expect(await screen.findByRole('radio', { name: /Ask to serve them/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Discard this row/i })).toBeInTheDocument()
    // …and the same-person judgement is ABSENT, not merely disabled: an exact match is
    // a settled duplicate (FR-DUP-09).
    expect(screen.queryByRole('radio', { name: /Different person/i })).not.toBeInTheDocument()
  })

  it('says who must agree before another agency’s person can be served', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    await user.click(await within(exact).findByRole('button', { name: /^Decide /i }))

    expect(
      await screen.findByText('Ministry of Education must agree first, and keeps the record'),
    ).toBeInTheDocument()
  })

  it('presents an exact match as settled and a possible one as a question', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    await user.click(await within(exact).findByRole('button', { name: /^Decide /i }))
    await user.click(
      within(await screen.findByRole('dialog', { name: 'Aisha Bello is already registered' })).getByRole('button', { name: /close/i }),
    )

    const possible = await openTab(user, /Possible matches/)
    await user.click(await within(possible).findByRole('button', { name: /^Decide /i }))
    const dialog = await screen.findByRole('dialog', { name: 'Is this the same person as Musa Sani?' })
    // Nothing is chosen for the officer: the same-person call is theirs.
    for (const radio of within(dialog).getAllByRole('radio')) expect(radio).not.toBeChecked()
    expect(within(dialog).getByRole('button', { name: 'Save decision' })).toBeDisabled()
  })

  it('offers adjudication AND discard-or-serve on a POSSIBLE match', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const possible = await openTab(user, /Possible matches/)
    await user.click(await within(possible).findByRole('button', { name: /^Decide /i }))

    expect(await screen.findByRole('radio', { name: /Different person/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Ask to serve them/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Discard this row/i })).toBeInTheDocument()
  })

  it('requires a justification before registering a possible match as a different person', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const possible = await openTab(user, /Possible matches/)
    await user.click(await within(possible).findByRole('button', { name: /^Decide /i }))
    await user.click(await screen.findByRole('radio', { name: /Different person/i }))
    await user.click(screen.getByRole('button', { name: /Save decision/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Give a reason')
    expect(resolveRow).not.toHaveBeenCalled()
  })

  /* ------------------------------------------------------ decisions are recorded */

  it('records a discard through the existing resolve endpoint', async () => {
    resolveRow.mockResolvedValue({ ...EXACT_ROW, resolution: 'skip' })
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    await user.click(await within(exact).findByRole('button', { name: /^Decide /i }))
    await user.click(await screen.findByRole('radio', { name: /Discard this row/i }))
    await user.click(screen.getByRole('button', { name: /Save decision/i }))

    await waitFor(() =>
      expect(resolveRow).toHaveBeenCalledWith('ib1', 1, expect.objectContaining({ resolution: 'skip' })),
    )
  })

  it('records provide-service against the matched record', async () => {
    resolveRow.mockResolvedValue({ ...EXACT_ROW, resolution: 'link' })
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    await user.click(await within(exact).findByRole('button', { name: /^Decide /i }))
    await user.click(await screen.findByRole('radio', { name: /Ask to serve them/i }))
    await user.click(screen.getByRole('button', { name: /Save decision/i }))

    // Linking names the existing beneficiary — that is what raises the request-to-serve.
    await waitFor(() =>
      expect(resolveRow).toHaveBeenCalledWith(
        'ib1', 1,
        expect.objectContaining({ resolution: 'link', beneficiary_id: 'ben-existing' }),
      ),
    )
  })

  /* ----------------------------------------------- the decision-state filter */

  /** Switch the open tab from the work to the decisions already made. */
  async function showDecided(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: /^Decided/ }))
  }

  it('opens on the work — undecided matches, not a mixed list', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const possible = await openTab(user, /Possible matches/)
    // Musa is undecided; Ibrahim was already decided, so he is not in the way.
    expect(await within(possible).findByText('Musa Sani')).toBeInTheDocument()
    expect(within(possible).queryByText('Ibrahim Danjuma')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^To decide/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows a recorded decision under Decided', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const possible = await openTab(user, /Possible matches/)
    await showDecided(user)

    expect(await within(possible).findByText('Ibrahim Danjuma')).toBeInTheDocument()
    // An undecided row is not a decision.
    expect(within(possible).queryByText('Musa Sani')).not.toBeInTheDocument()
  })

  it('never lists a row the engine did not flag', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Already registered/)
    await screen.findByRole('button', { name: /^Decide Aisha/ })
    // Halima matched nothing, so she is not a duplicate question at all.
    expect(screen.queryByText('Halima Yusuf')).not.toBeInTheDocument()
    await showDecided(user)
    expect(screen.queryByText('Halima Yusuf')).not.toBeInTheDocument()
  })

  it('does not count rows in a batch that can no longer be decided as awaiting', async () => {
    // Once committed, the server refuses a resolution, so it is not outstanding work.
    serveQueue([EXACT_ROW, PROBABLE_ROW, CLEAN_ROW, DECIDED_ROW], batch({ status: 'completed' }))
    const user = userEvent.setup()
    renderPage()
    await ready()

    const possible = await openTab(user, /Possible matches/)
    expect(await within(possible).findByText('Nothing to decide')).toBeInTheDocument()

    // A decision made before it closed can be read, but no longer changed.
    await showDecided(user)
    expect(await within(possible).findByRole('button', { name: 'View Ibrahim Danjuma' })).toBeInTheDocument()
    expect(within(possible).queryByRole('button', { name: /^(Decide|Change) / })).not.toBeInTheDocument()
  })

  /**
   * The whole journey, through the tabs that remain: open on the work, decide a row,
   * watch it leave the queue, and find it again where decisions live.
   *
   * Worth pinning as one test rather than four: the value of the filter is that these
   * steps compose, and a decided row that stayed in "Awaiting" — or vanished entirely —
   * would pass every individual assertion above.
   */
  it('carries a match from awaiting, through a decision, to decided', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)

    // 1. It starts as outstanding work, and the tab counts it.
    expect(await within(exact).findByRole('button', { name: 'Decide Aisha Bello' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Already registered/ })).toHaveTextContent('1')

    // 2. Decide it. The decision invalidates the batch query, so what the refetch
    //    returns has to be staged BEFORE saving — otherwise the list refreshes from the
    //    old mock and the assertion below measures nothing.
    resolveRow.mockResolvedValue({ ...EXACT_ROW, resolution: 'skip' })
    serveQueue([{ ...EXACT_ROW, resolution: 'skip', resolved_at: '2026-08-18T09:00:00Z' }, PROBABLE_ROW])

    await user.click(await within(exact).findByRole('button', { name: /^Decide /i }))
    await user.click(await screen.findByRole('radio', { name: /Discard this row/i }))
    await user.click(screen.getByRole('button', { name: /Save decision/i }))
    await waitFor(() => expect(resolveRow).toHaveBeenCalled())

    // 3. It leaves the queue — the work is done, so it stops being work.
    await waitFor(() =>
      expect(within(screen.getByRole('tabpanel')).getByText('Nothing to decide')).toBeInTheDocument(),
    )

    // 4. ...and it is findable where decisions live, not lost.
    await showDecided(user)
    const decidedTable = await screen.findByRole('table', { name: 'People already registered' })
    expect(await within(decidedTable).findByRole('button', { name: 'Change Aisha Bello' })).toBeInTheDocument()
  })

  /* -------------------------------------------------------- bulk decisions */

  /** Tick every row of the open tab. */
  async function selectAllRows(user: ReturnType<typeof userEvent.setup>, caption: string) {
    const table = await screen.findByRole('table', { name: caption })
    for (const box of await within(table).findAllByRole('checkbox')) await user.click(box)
  }

  it('decides many exact matches at once', async () => {
    // The case this exists for: a re-uploaded cohort where every row is the same person
    // as an existing record, and the only question is serve-or-discard.
    resolveRow.mockResolvedValue({ ...EXACT_ROW, resolution: 'skip' })
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Already registered/)
    await selectAllRows(user, 'People already registered')
    expect(await screen.findByText('1 selected')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Discard$/ }))

    // Discard is irreversible, so it now asks first (DESIGN.md §5.7). It used to start
    // an unstoppable loop on one click.
    expect(await screen.findByRole('heading', { name: 'Discard 1 row?' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Discard' }))

    await waitFor(() =>
      expect(resolveRow).toHaveBeenCalledWith('ib1', 1, expect.objectContaining({ resolution: 'skip' })),
    )
  })

  it('does not discard anything if the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Already registered/)
    await selectAllRows(user, 'People already registered')
    await user.click(screen.getByRole('button', { name: /^Discard$/ }))
    await user.click(screen.getByRole('button', { name: /^Cancel$/ }))

    expect(resolveRow).not.toHaveBeenCalled()
    // Still selected, so the officer has not lost their place.
    expect(screen.getByText('1 selected')).toBeInTheDocument()
  })

  it('records an intervention, not a request-to-serve, on a record this MDA already owns', async () => {
    // The bug this replaces: bulk "Provide service" sent `link` for every match,
    // including records the MDA already owns — asking the server for permission to serve
    // its own beneficiary, which it refuses. Re-uploading your own list is the normal
    // case for a repeat activity, so this was the batch path most officers hit first.
    const owned = {
      ...EXACT_ROW,
      match: {
        band: 'exact' as const,
        candidates: [
          {
            ...registryCandidate('exact', 'deterministic'),
            owned_by_you: true,
            reveal: {
              ...registryCandidate('exact', 'deterministic').reveal,
              id: 'ben-mine',
              owner_mda: { id: 'm1', name: 'Ministry of Health' },
            },
          },
        ],
      },
    }
    serveQueue([owned])
    resolveRow.mockResolvedValue({ ...owned, resolution: 'own' })

    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Already registered/)
    await selectAllRows(user, 'People already registered')
    await user.click(screen.getByRole('button', { name: 'Serve these people' }))

    await waitFor(() =>
      expect(resolveRow).toHaveBeenCalledWith(
        'ib1',
        1,
        expect.objectContaining({ resolution: 'own', beneficiary_id: 'ben-mine' }),
      ),
    )
  })

  it('refuses to decide a row that matched more than one record', async () => {
    // The single-row control makes the officer choose WHICH record. Picking the first
    // arbitrarily in bulk would make that choice for them, invisibly.
    const ambiguous = {
      ...EXACT_ROW,
      match: {
        band: 'exact' as const,
        candidates: [
          registryCandidate('exact', 'deterministic'),
          {
            ...registryCandidate('exact', 'deterministic'),
            reveal: { ...registryCandidate('exact', 'deterministic').reveal, id: 'ben-other' },
          },
        ],
      },
    }
    serveQueue([ambiguous])

    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Already registered/)
    await selectAllRows(user, 'People already registered')
    await user.click(screen.getByRole('button', { name: 'Serve these people' }))

    await waitFor(() => expect(resolveRow).not.toHaveBeenCalled())
    // ...and it says WHY, rather than an anonymous "could not be saved".
    expect(await screen.findByText(/1 matched more than one person. Decide those one by one/)).toBeInTheDocument()
  })
  it('links each exact match to its own matched record', async () => {
    // There is no single "the" beneficiary across a selection — each row carries its own
    // candidate, and the server rejects an id that is not a candidate for that row.
    resolveRow.mockResolvedValue({ ...EXACT_ROW, resolution: 'link' })
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Already registered/)
    await selectAllRows(user, 'People already registered')
    await user.click(screen.getByRole('button', { name: 'Serve these people' }))

    await waitFor(() =>
      expect(resolveRow).toHaveBeenCalledWith(
        'ib1',
        1,
        expect.objectContaining({ resolution: 'link', beneficiary_id: 'ben-existing' }),
      ),
    )
  })

  it('offers no bulk same-person judgement on probable matches', async () => {
    // FR-DUP-09 / Decisions §9: asserting sameness across many people without anyone
    // looking is the auto-merge the rule forbids. Discard creates nothing, so it stays.
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Possible matches/)
    await selectAllRows(user, 'Possible matches')

    expect(await screen.findByText('1 selected')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Serve these people' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Discard$/ })).toBeInTheDocument()
  })

  it('offers bulk only over the awaiting queue', async () => {
    // Selecting across decided rows invites re-deciding something already settled.
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Possible matches/)
    await showDecided(user)

    const table = await screen.findByRole('table', { name: 'Possible matches' })
    expect(within(table).queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('keeps a failed row selected so it can be retried', async () => {
    resolveRow.mockRejectedValue(new Error('boom'))
    const user = userEvent.setup()
    renderPage()
    await ready()

    await openTab(user, /Already registered/)
    await selectAllRows(user, 'People already registered')
    await user.click(screen.getByRole('button', { name: 'Serve these people' }))

    expect(await screen.findByText('0 of 1 saved')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('1 selected')).toBeInTheDocument())
  })

  it('says nothing is decided yet, not that there are no matches', async () => {
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    await showDecided(user)

    expect(await within(exact).findByText('No decisions yet')).toBeInTheDocument()
  })

  /* ------------------------------------------------------------- permissions */

  it('refuses the module without beneficiary.view', async () => {
    auth.perms = []
    renderPage()

    expect(await screen.findByText(/do not have permission to view duplicates/i)).toBeInTheDocument()
    expect(duplicates).not.toHaveBeenCalled()
  })

  it('shows matches but no decision controls without beneficiary.create', async () => {
    auth.perms = ['beneficiary.view']
    const user = userEvent.setup()
    renderPage()
    await ready()

    const exact = await openTab(user, /Already registered/)
    expect(within(exact).queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(await within(exact).findByRole('button', { name: 'View Aisha Bello' }))

    expect(await screen.findByText(/do not have permission to decide this/i)).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /Discard this row/i })).not.toBeInTheDocument()
  })

  it('hides the pre-serve search without the lookup permission', async () => {
    auth.perms = ['beneficiary.view', 'beneficiary.create']
    renderPage()
    await ready()

    expect(screen.queryByRole('tab', { name: 'Check a person' })).not.toBeInTheDocument()

    auth.perms = OFFICER
    renderPage()
    expect(await screen.findAllByRole('tab', { name: 'Check a person' })).not.toHaveLength(0)
  })
})
