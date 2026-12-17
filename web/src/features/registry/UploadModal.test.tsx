import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { UploadModal } from './UploadModal'
import { importApi } from './api'
import { activityApi, programmeApi } from '@/features/programmes/api'

/**
 * The upload form: the ONLY way beneficiaries enter from a file. Nobody can be registered by
 * hand, so if the upload is wrongly blocked an MDA cannot register anyone. Reviewing the rows
 * is covered by `ImportBatchPage.test`.
 */

vi.mock('./api', () => ({
  importApi: { list: vi.fn(), get: vi.fn(), upload: vi.fn(), confirm: vi.fn(), resolveRow: vi.fn() },
}))
vi.mock('@/features/programmes/api', () => ({
  programmeApi: { list: vi.fn(), get: vi.fn(), catalog: vi.fn() },
  activityApi: { list: vi.fn(), listForProgramme: vi.fn(), get: vi.fn() },
  enrollmentApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
}))

vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    hasPermission: () => true,
    hasAnyPermission: () => true,
    user: { mda: { id: 'm-1' } },
    status: 'authenticated',
  }),
}))

const navigate = vi.fn()
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual<typeof import('react-router-dom')>('react-router-dom')),
  useNavigate: () => navigate,
}))

const upload = importApi.upload as Mock
const listActivities = activityApi.list as Mock
const listCatalog = programmeApi.catalog as Mock

const page = <T,>(items: T[]) => ({ items, pagination: { page: 1, per_page: 25, total: items.length, total_pages: 1 } })

/** The catalog programme — the precondition for any upload (§9, programme-first). */
const PROGRAMME = { id: 'p-1', name: 'Cash Transfer', type: 'individual', status: 'active' }

/** An OPTIONAL activity under that programme. */
const ACTIVITY = {
  id: 'a-1',
  name: 'Cash transfer — Q3',
  programme_id: 'p-1',
  involves_beneficiaries: true,
  status: 'active',
}

/**
 * The catalog, activity list and batch list are separate queries, so the batch table can
 * be on screen while a dropdown is still empty. Anchor on the option itself before
 * selecting it, or the test races the query it depends on.
 */
async function chooseProgramme(user: ReturnType<typeof userEvent.setup>, name = PROGRAMME.name) {
  await screen.findByRole('option', { name })
  await user.selectOptions(screen.getByLabelText(/^programme/i), PROGRAMME.id)
}

async function chooseActivity(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('option', { name: ACTIVITY.name })
  await user.selectOptions(screen.getByLabelText(/^activity/i), ACTIVITY.id)
}

/**
 * FileField keeps the real `<input type="file">` visually hidden behind a dropzone, so
 * `user.upload` (which checks pointer visibility) will not drive it. Firing the change
 * directly is the honest equivalent of the browser handing back a chosen file.
 */
function attachFile(name = 'cohort.csv') {
  const input = screen.getByLabelText(/^file$/i) as HTMLInputElement
  fireEvent.change(input, { target: { files: [new File(['first_name\nAda'], name, { type: 'text/csv' })] } })
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <UploadModal onClose={() => {}} />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('UploadModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listActivities.mockResolvedValue(page([ACTIVITY]))
    listCatalog.mockResolvedValue(page([PROGRAMME]))
  })

  it('refuses to upload without a programme, before touching the network', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await user.click(screen.getByRole('button', { name: 'Upload and check' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/choose a programme/i)
    // Programme-first is the hard precondition: nothing is sent until it is satisfied.
    expect(upload).not.toHaveBeenCalled()
  })

  it('refuses to upload without a file once a programme is chosen', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await chooseProgramme(user)
    await user.click(screen.getByRole('button', { name: 'Upload and check' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/choose a file/i)
    expect(upload).not.toHaveBeenCalled()
  })

  it('uploads with a programme and NO activity — the whole point of the change', async () => {
    upload.mockResolvedValue({ id: 'ib-9' })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await chooseProgramme(user)
    await user.selectOptions(screen.getByLabelText(/where the data came from/i), 'kobo')
    attachFile()

    await user.click(screen.getByRole('button', { name: 'Upload and check' }))

    // (file, programmeId, activityId, source) — activity undefined, not '': an intake
    // that does not know which activity delivered says so rather than inventing one.
    await waitFor(() => expect(upload).toHaveBeenCalledWith(expect.any(File), 'p-1', undefined, 'kobo'))
    expect(navigate).toHaveBeenCalledWith('/imports/ib-9')
  })

  it('still allows binding an activity when the officer knows it', async () => {
    upload.mockResolvedValue({ id: 'ib-9' })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await chooseProgramme(user)
    await chooseActivity(user)
    attachFile()
    await user.click(screen.getByRole('button', { name: 'Upload and check' }))

    await waitFor(() => expect(upload).toHaveBeenCalledWith(expect.any(File), 'p-1', 'a-1', undefined))
  })

  it('only offers activities that run the selected programme', async () => {
    // An activity belongs to exactly one programme, so offering another's would let the
    // two contradict each other — which the server rejects at upload.
    listActivities.mockResolvedValue(page([ACTIVITY, { ...ACTIVITY, id: 'a-2', name: 'Food — Q3', programme_id: 'p-9' }]))
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await chooseProgramme(user)

    const activitySelect = screen.getByLabelText(/^activity/i)
    expect(within(activitySelect).getByRole('option', { name: ACTIVITY.name })).toBeInTheDocument()
    expect(within(activitySelect).queryByRole('option', { name: 'Food — Q3' })).not.toBeInTheDocument()
  })

  it('clears a chosen activity when the programme changes', async () => {
    upload.mockResolvedValue({ id: 'ib-9' })
    listCatalog.mockResolvedValue(page([PROGRAMME, { ...PROGRAMME, id: 'p-2', name: 'Food Support' }]))
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await chooseProgramme(user)
    await chooseActivity(user)

    // Switching programme must not leave the old activity attached to the new one.
    await user.selectOptions(screen.getByLabelText(/^programme/i), 'p-2')
    attachFile()
    await user.click(screen.getByRole('button', { name: 'Upload and check' }))

    await waitFor(() => expect(upload).toHaveBeenCalledWith(expect.any(File), 'p-2', undefined, undefined))
  })

  it('surfaces a rejected upload instead of navigating away', async () => {
    upload.mockRejectedValue(new Error('boom'))
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await chooseProgramme(user)
    attachFile()
    await user.click(screen.getByRole('button', { name: 'Upload and check' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/upload failed/i)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('having no usable activity no longer blocks importing', async () => {
    // The regression this change exists to remove: an MDA with no activity could not
    // register anyone at all.
    listActivities.mockResolvedValue(page([{ ...ACTIVITY, involves_beneficiaries: false }]))
    upload.mockResolvedValue({ id: 'ib-9' })
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: PROGRAMME.name })

    await chooseProgramme(user)
    attachFile()
    await user.click(screen.getByRole('button', { name: 'Upload and check' }))

    await waitFor(() => expect(upload).toHaveBeenCalledWith(expect.any(File), 'p-1', undefined, undefined))
  })

  it('blocks the upload and explains when no catalog programme exists', async () => {
    // Programmes are created centrally (§10), so an MDA cannot fix this itself — say who can.
    listCatalog.mockResolvedValue(page([]))

    renderPage()

    expect(await screen.findByRole('status')).toHaveTextContent(/you have no programme yet/i)
    expect(screen.getByRole('button', { name: 'Upload and check' })).toBeDisabled()
  })

})
