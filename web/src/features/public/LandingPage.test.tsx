import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Mock } from 'vitest'
import { App } from '@/app/App'
import { authApi } from '@/lib/api/authApi'
import { tokenStore } from '@/lib/api/tokenStore'
import { makeUser, renderWithProviders } from '@/test/harness'

vi.mock('@/lib/api/authApi', () => ({
  authApi: {
    login: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
    mfaChallenge: vi.fn(),
    mfaEnroll: vi.fn(),
    mfaVerify: vi.fn(),
  },
}))

const me = authApi.me as Mock

/**
 * The public landing page at `/`.
 *
 * The load-bearing property is what it does NOT do: an anonymous visitor is entitled to
 * know what JIG-SPOTS is for, not what is in it. Everything in it is personal data about
 * people who never consented to a public page, so the landing page reads nothing from
 * the API and renders none of the authenticated shell (NDPA/NDPR).
 */
describe('public landing page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    tokenStore.clear()
  })

  /* ------------------------------------------------------------- it renders */

  it('greets an anonymous visitor at the site root', async () => {
    renderWithProviders(<App />, '/')

    expect(
      await screen.findByRole('heading', { level: 1, name: /one social protection register for every agency/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/record who they serve and what they deliver/i)).toBeInTheDocument()
  })

  it('carries every section', async () => {
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    // Named by their headings, which is also how a screen-reader user finds them.
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent ?? '')
    for (const expected of [
      /one record, shared by the agencies/i, // 01 about
      /what jig-spots provides/i, // 02 capabilities
      /from a programme to the evidence/i, // 03 how it works
      /built for all 27 local government areas/i, // 04 across the state
      /raising a complaint/i, // 05 grievance redress
      /who uses jig-spots/i, // 06 stakeholders
      /questions people ask/i, // 07 FAQs
      /staff sign in/i, // access panel
    ]) {
      expect(headings.some((h) => expected.test(h))).toBe(true)
    }

    // Header, main and footer — landmarks rather than headings.
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(screen.getByText(/© 2026 jigawa state government/i)).toBeInTheDocument()
  })

  it('names the five delivery steps in the order they happen', async () => {
    // The numbering is information: nothing is delivered to someone unregistered, and no
    // insight precedes the delivery it describes.
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const how = screen.getByRole('heading', { name: /from a programme to the evidence/i }).closest('section')
    const steps = within(how!).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(steps).toEqual([
      'A programme is defined',
      'People are registered',
      'A service is delivered',
      'Feedback is heard',
      'Evidence comes back',
    ])
  })

  /* ------------------------------------------------------------------- FAQs */

  it('answers the questions a visitor actually arrives with, collapsed until asked', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    // Native <details>: the question is a summary, and the answer is in the DOM but
    // closed. That is what makes it keyboard-operable with no ARIA of our own.
    const question = screen.getByText(/can i create an account\?/i)
    const disclosure = question.closest('details')
    expect(disclosure).not.toBeNull()
    expect(disclosure).not.toHaveAttribute('open')

    await user.click(question)
    expect(disclosure).toHaveAttribute('open')

    // The answer that matters most: there is no public sign-up, and we say so.
    expect(within(disclosure!).getByText(/no public sign-up/i)).toBeInTheDocument()
  })

  it('points every question back at the agency, never at a public form or a phone number', async () => {
    // The page collects nothing and publishes no contact route. An FAQ is exactly where
    // an invented mailbox or hotline would creep in, so this asserts their absence
    // rather than trusting the copy to stay disciplined.
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const faqs = screen.getByRole('heading', { name: /questions people ask/i }).closest('section')
    expect(faqs).not.toBeNull()

    expect(within(faqs!).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(faqs!).queryByRole('button')).not.toBeInTheDocument()
    for (const link of within(faqs!).getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toMatch(/^(tel:|mailto:)/)
    }

    // And the register/lookup expectations are answered, not left to be discovered.
    expect(within(faqs!).getByText(/there is no public lookup/i)).toBeInTheDocument()
    expect(within(faqs!).getByText(/it is not a place to apply/i)).toBeInTheDocument()
  })

  it('sends the resources question to the Resources route through the router', async () => {
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const faqs = screen.getByRole('heading', { name: /questions people ask/i }).closest('section')
    const resources = within(faqs!).getByRole('link', { name: /open resources/i })

    // A real route, so it must be a router link — an <a href="/resources"> would reload
    // the whole application to reach a page the SPA already holds.
    expect(resources).toHaveAttribute('href', '/resources')
  })

  /* --------------------------------------------------------- no system data */

  it('reads nothing from the API', async () => {
    // The whole point. A landing page that fetches is a landing page that can leak.
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(me).not.toHaveBeenCalled()
  })

  it('states no beneficiary, coverage or delivery figure', async () => {
    // Anything that reads as a measurement is a claim about real people. The only
    // numerals allowed on this page are section and step numbers, the number of LGAs,
    // and the copyright year. The duplicate-check drawing masks its NIN with no digits.
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const text = document.body.textContent ?? ''
    const allowed = new Set(['01', '02', '03', '04', '05', '06', '07', '1', '2', '3', '4', '5', '27', '2026'])
    const numbers = text.match(/\d[\d,.]*/g) ?? []

    expect(numbers.filter((n) => !allowed.has(n))).toEqual([])
    // No percentages, and no naira figures.
    expect(text).not.toMatch(/\d\s*%/)
    expect(text).not.toMatch(/₦/)
  })

  it('draws the state as boundaries only, and labels the duplicate check as an illustration', async () => {
    // A real outline on a government page is read as a data map unless it says
    // otherwise, and a drawn record is read as a real one unless it says otherwise.
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const map = screen.getByRole('img', { name: /shows no programme data/i })
    expect(map.querySelectorAll('path')).toHaveLength(27)
    expect(screen.getByText(/illustration of the duplicate check, not a real record/i)).toBeInTheDocument()

    // All 27 LGAs are listed in words too, so the map is not the only way to read them.
    const list = screen.getByRole('list', { name: /local government areas of jigawa state/i })
    expect(within(list).getAllByRole('listitem')).toHaveLength(27)
  })

  it('offers no public grievance submission', async () => {
    // Intake runs through MDA channels, where an officer can identify the person and the
    // programme. A public form would collect personal data from an anonymous visitor
    // into a queue with no owner.
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    expect(screen.queryByRole('button', { name: /submit.*grievance/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /submit.*grievance/i })).not.toBeInTheDocument()
    const route = screen.getByRole('list', { name: /how a complaint travels/i })
    expect(within(route).getAllByRole('listitem')).toHaveLength(5)
  })

  it('does not render the authenticated shell', async () => {
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    // The app's nav rail and its account control belong behind the login.
    expect(screen.queryByRole('navigation', { name: /main/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument()
  })

  /* -------------------------------------------------------------- the door */

  it('routes every sign-in action to the auth page', async () => {
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const logins = screen.getAllByRole('link', { name: /sign in/i })
    expect(logins.length).toBeGreaterThanOrEqual(3) // header, hero, access panel
    for (const link of logins) {
      expect(link).toHaveAttribute('href', '/login')
    }
  })

  it('takes an anonymous visitor to the login page when they click Staff sign in', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    await user.click(screen.getAllByRole('link', { name: /sign in/i })[0])

    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  /* ----------------------------------------------------- already signed in */

  it('sends a signed-in user straight to their dashboard instead of the landing page', async () => {
    // The landing page is for people who are not yet in. It must never stand between
    // someone with a session and their work.
    tokenStore.set('token-123')
    me.mockResolvedValue(makeUser({ role: { key: 'mda_admin', name: 'MDA Admin' } }))

    renderWithProviders(<App />, '/')

    await screen.findByText(/loading|mda|dashboard/i, undefined, { timeout: 3000 }).catch(() => undefined)
    expect(
      screen.queryByRole('heading', { level: 1, name: /one social protection register for every agency/i }),
    ).not.toBeInTheDocument()
  })

  /* ------------------------------------------------------------ navigation */

  it('offers the section anchors, and a mobile menu button that discloses them', async () => {
    const user = userEvent.setup()
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const header = screen.getByRole('banner')
    expect(within(header).getByRole('link', { name: 'About' })).toHaveAttribute('href', '#about')
    expect(within(header).getByRole('link', { name: 'Grievance redress' })).toHaveAttribute(
      'href',
      '#grievance-redress',
    )

    // Found by the panel it promises to control, not by role+name: jsdom lays out at
    // desktop width, where this button is correctly `display: none` and so has neither a
    // computed accessible name nor a place in the accessibility tree. The disclosure
    // being tested is not a function of viewport width.
    const menuButton = header.querySelector<HTMLButtonElement>('[aria-controls="landing-mobile-nav"]')
    expect(menuButton).not.toBeNull()
    expect(menuButton).toHaveAttribute('aria-expanded', 'false')
    expect(menuButton).toHaveTextContent('Open menu') // its label, for a screen reader
    expect(document.getElementById('landing-mobile-nav')).toBeNull()

    await user.click(menuButton as HTMLButtonElement)

    expect(menuButton).toHaveAttribute('aria-expanded', 'true')
    expect(menuButton).toHaveTextContent('Close menu')

    // The panel it named now exists, and carries the same anchors.
    const panel = document.getElementById('landing-mobile-nav')
    expect(panel).not.toBeNull()
    expect(within(panel as HTMLElement).getByText('Grievance redress')).toBeInTheDocument()
  })

  it('opens with a skip link, so a keyboard user is not walked through the nav', async () => {
    renderWithProviders(<App />, '/')
    await screen.findByRole('heading', { level: 1 })

    const skip = screen.getByRole('link', { name: /skip to content/i })
    expect(skip).toHaveAttribute('href', '#main')
  })
})
