import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/Toast/ToastProvider'
import { MatchingConfigPage } from './MatchingConfigPage'
import { matchingApi } from './api'
import type { MatchingConfig } from './types'

vi.mock('./api', () => ({
  matchingApi: { getConfig: vi.fn(), versions: vi.fn(), publish: vi.fn() },
}))

vi.mock('@/lib/auth/AuthProvider', () => ({
  useAuth: () => ({
    hasPermission: () => true,
    hasAnyPermission: () => true,
    user: { mda: { id: 'm-1' } },
    status: 'authenticated',
  }),
}))

const getConfig = matchingApi.getConfig as Mock
const publish = matchingApi.publish as Mock

function makeConfig(): MatchingConfig {
  return {
    id: 'cfg-1',
    version: 1,
    is_active: true,
    deterministic_rules: [['nin'], ['bvn']],
    fuzzy_fields: [
      { field: 'last_name', comparator: 'phonetic', weight: 0.6 },
      { field: 'first_name', comparator: 'phonetic', weight: 0.4 },
    ],
    review_threshold: 0.75,
    auto_accept_threshold: 0.92,
    exact_match_behaviour: 'confirm',
    description: 'Default',
    created_by: null,
    created_at: null,
    updated_at: null,
  }
}

function renderPage(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

describe('MatchingConfigPage', () => {
  beforeEach(() => vi.clearAllMocks())

  /** A range input has no typing to simulate; it reports the value it was dragged to. */
  const drag = (label: string, value: number) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value: String(value) } })

  it('changes the review limit and publishes a new confirmed version', async () => {
    getConfig.mockResolvedValue(makeConfig())
    publish.mockResolvedValue({ ...makeConfig(), id: 'cfg-2', version: 2, review_threshold: 0.8 })
    const user = userEvent.setup()
    renderPage(<MatchingConfigPage />)

    const button = await screen.findByRole('button', { name: 'Publish version 2' })
    // Nothing has changed, so there is nothing to publish.
    expect(button).toBeDisabled()

    drag('Review from', 80)
    await user.click(button)
    // The dialog names the consequence.
    expect(await screen.findByText(/new imports are checked with these rules/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() =>
      expect(publish).toHaveBeenCalledWith(
        expect.objectContaining({
          review_threshold: 0.8,
          exact_match_behaviour: 'confirm',
          auto_accept_threshold: 0.92,
        }),
      ),
    )
  })

  it('blocks publishing when auto-accept starts below the review limit', async () => {
    getConfig.mockResolvedValue(makeConfig())
    const user = userEvent.setup()
    renderPage(<MatchingConfigPage />)

    const button = await screen.findByRole('button', { name: 'Publish version 2' })
    drag('Auto-accept from', 50)
    await user.click(button)

    expect(await screen.findByText('Auto-accept must start at or above the review limit.')).toBeInTheDocument()
    expect(publish).not.toHaveBeenCalled()
  })

  it('blocks publishing until the weights add up to 100%', async () => {
    getConfig.mockResolvedValue(makeConfig())
    renderPage(<MatchingConfigPage />)

    const button = await screen.findByRole('button', { name: 'Publish version 2' })
    drag('Weight for Last name', 70)

    expect(screen.getByText('Total 110%')).toBeInTheDocument()
    expect(button).toBeDisabled()

    drag('Weight for First name', 30)
    expect(button).toBeEnabled()
  })
})
