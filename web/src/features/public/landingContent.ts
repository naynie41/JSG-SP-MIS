import { BarChart3, Building2, ClipboardList, Handshake, House, MessageSquareWarning, Network, Package, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/**
 * Every word on the public landing page.
 *
 * Kept as data so the page markup stays readable and so a reviewer can check the COPY —
 * which is the part with rules — in one place. Nothing here is a measurement: there are
 * no counts, no coverage figures, no budgets. The only numerals on the page are section
 * and step numbers, the number of LGAs, and the copyright year.
 */

export interface Pillar {
  title: string
  body: string
}

/** About — what the system is, in three verbs. */
export const PILLARS: Pillar[] = [
  {
    title: 'Coordinate',
    body:
      'Agencies work from one shared record instead of separate lists, so they see where programmes ' +
      'overlap before they deliver, not after.',
  },
  {
    title: 'Deliver',
    body:
      'Each agency runs its own activities and keeps ownership of the people it registered, while ' +
      'still able to refer them onward.',
  },
  {
    title: 'Monitor',
    body:
      'Officers and oversight bodies draw on the same evidence, and every figure traces back to a ' +
      'delivery record.',
  },
]

export interface Capability {
  icon: LucideIcon
  title: string
  body: string
}

/** What it provides — the modules, described by what they let someone do. */
export const CAPABILITIES: Capability[] = [
  {
    icon: ClipboardList,
    title: 'Programme catalogue',
    body:
      'One state catalogue of social protection programmes. Agencies deliver against it, and no ' +
      'agency creates its own version of the same scheme.',
  },
  {
    icon: Users,
    title: 'Beneficiary register',
    body:
      'A shared register with clear ownership and a traceable source for every record. Duplicate ' +
      'registration is caught as records arrive, not cleaned up later.',
  },
  {
    icon: Package,
    title: 'Service delivery',
    body:
      'Every benefit is recorded against the activity that delivered it, so a person’s history is ' +
      'visible to the agencies entitled to see it.',
  },
  {
    icon: MessageSquareWarning,
    title: 'Grievance redress',
    body:
      'Complaints and appeals raised through agency channels are tracked to a resolution, with the ' +
      'time taken visible to whoever is accountable.',
  },
  {
    icon: BarChart3,
    title: 'Reporting',
    body:
      'Dashboards and exports scoped to what each role may see, drawn from delivery records rather ' +
      'than manual returns.',
  },
]

export interface Step {
  title: string
  body: string
}

/**
 * How it works — the actual order of operations. The order is information: a service
 * cannot be recorded before the person is registered, and evidence cannot precede the
 * delivery it describes.
 */
export const STEPS: Step[] = [
  {
    title: 'A programme is defined',
    body: 'The state catalogue defines it centrally, so every agency delivering it means the same thing.',
  },
  {
    title: 'People are registered',
    body: 'An agency registers people through its own activity, from field data or an existing system.',
  },
  {
    title: 'A service is delivered',
    body: 'The benefit is recorded against that activity and that person, on the day it happened.',
  },
  {
    title: 'Feedback is heard',
    body: 'Questions, complaints and appeals are logged and followed to an outcome.',
  },
  {
    title: 'Evidence comes back',
    body: 'What was delivered shapes the next decision about who is covered and where the gaps are.',
  },
]

/** The step drawn as the lime node: delivery is the moment the system exists to record. */
export const HIGHLIGHTED_STEP = 2

export interface Stakeholder {
  icon: LucideIcon
  title: string
  body: string
}

/** Who uses it — and what each group gets from it. */
export const STAKEHOLDERS: Stakeholder[] = [
  {
    icon: Building2,
    title: 'Government MDAs',
    body:
      'Run your own programmes and keep ownership of the records you created, while seeing enough of ' +
      'the wider picture to avoid delivering twice.',
  },
  {
    icon: Network,
    title: 'SP Coordination Unit',
    body:
      'Maintain the programme catalogue and the rules everyone works to, and monitor delivery across ' +
      'agencies from one place.',
  },
  {
    icon: Handshake,
    title: 'Development partners',
    body:
      'Follow the programmes you fund and what was delivered against them, without access to personal ' +
      'records.',
  },
  {
    icon: House,
    title: 'Beneficiaries and communities',
    body:
      'Register once and be known across programmes, with a route to raise a concern and have it ' +
      'answered by the agency responsible.',
  },
]

export interface RouteStop {
  title: string
  body: string
  /** The stop that is JIG-SPOTS itself, drawn as the lime node. */
  system?: boolean
}

/** Grievance redress — how a complaint actually travels. Descriptive, not a submission form. */
export const GRIEVANCE_ROUTE: RouteStop[] = [
  { title: 'Grievance officer', body: 'Hears the concern in the community' },
  { title: 'Agency intake', body: 'Records who and which programme' },
  { title: 'Logged in JIG-SPOTS', body: 'Given a reference and a clock', system: true },
  { title: 'Agency administrator', body: 'Investigates and responds' },
  { title: 'Resolution', body: 'The outcome is recorded' },
]

export interface Faq {
  question: string
  answer: string
  /** An optional onward route. Only for answers where the next step is a real page. */
  link?: { label: string; to: string }
}

/**
 * Questions people ask — the ones a member of the public actually arrives with.
 *
 * Most of these are answered by saying what the system does NOT do, and that is the
 * point: the commonest expectations of a government portal — sign up, look yourself up,
 * apply here — are all wrong for this one, and leaving a visitor to discover that by
 * hunting for a button is worse than telling them plainly.
 *
 * Two rules bind this copy, both inherited from the page itself:
 *
 *  - **No figures.** Not a count, not a coverage percentage, and not a timeframe. A
 *    "resolved within N days" answer would be an SLA commitment invented on a landing
 *    page; the real ones live with the agencies. `LandingPage.test.tsx` enforces the
 *    absence of stray digits, so a number added here fails the suite rather than shipping.
 *  - **No contact details.** No phone number, address or mailbox appears anywhere on
 *    this page, so no answer may imply one. Every route out of a question ends at the
 *    agency that holds the record, which is the body actually accountable for it.
 */
export const FAQS: Faq[] = [
  {
    question: 'Who is JIG-SPOTS for?',
    answer:
      'It is a working system for the ministries, departments and agencies that deliver social ' +
      'protection in Jigawa State, and for the bodies that oversee them. This page explains what it ' +
      'does; the system behind it is not open to the public.',
  },
  {
    question: 'Can I create an account?',
    answer:
      'No. JIG-SPOTS has no public sign-up. Accounts are issued by the ministry, department or agency ' +
      'you work for, and each one carries a role that decides what its holder may see and do.',
  },
  {
    question: 'How do I register for a social protection programme?',
    answer:
      'Through the agency running the programme, as part of its own activity — in the field, or from ' +
      'records it already holds. JIG-SPOTS records that registration; it is not a place to apply.',
  },
  {
    question: 'I am already registered. Can I look up my record here?',
    answer:
      'No. Nothing about a registered person is published here, and there is no public lookup. Ask ' +
      'the agency that registered you: it holds your record and is accountable for it.',
  },
  {
    question: 'How do I raise a complaint about a programme?',
    answer:
      'Through the agency delivering it, at its grievance officer or intake desk. From there it is ' +
      'logged in JIG-SPOTS and followed until it reaches an outcome.',
    link: { label: 'How a complaint travels', to: '#grievance-redress' },
  },
  {
    question: 'Why does this page show no beneficiary numbers?',
    answer:
      'Those figures are about real people who never agreed to a public page. They are read inside ' +
      'the system, by the roles entitled to read them.',
  },
  {
    question: 'Where can I find policies, guidelines and reports?',
    answer:
      'On the Resources page. Anyone can read and download what is published there, without an ' +
      'account.',
    link: { label: 'Open Resources', to: '/resources' },
  },
  {
    question: 'Is personal information kept safe?',
    answer:
      'Access is role-based, so a user reaches only the records their role allows, and every action ' +
      'on a record is written to an audit trail. Identifying details stay masked unless someone is ' +
      'specifically permitted to see them.',
  },
  {
    question: 'Who runs JIG-SPOTS?',
    answer:
      'The Jigawa State Government. The programme catalogue and the rules every agency works to are ' +
      'maintained centrally, while each agency owns and runs its own delivery.',
  },
]

/**
 * Header navigation.
 *
 * Section anchors on the landing page, plus `/resources`, which is a real route.
 * LandingHeader sends anchors through the router as `/#section` when it is rendered on
 * any other page, so they never point at nothing.
 */
export const NAV_LINKS = [
  { label: 'About', to: '#about' },
  { label: 'What it provides', to: '#programmes' },
  { label: 'Resources', to: '/resources' },
  { label: 'Grievance redress', to: '#grievance-redress' },
  { label: 'Questions', to: '#faq' },
]

/** Footer link groups. Same rule as the header: anchors are landing-page sections. */
export const FOOTER_LINKS: { heading: string; links: { label: string; to: string }[] }[] = [
  {
    heading: 'About',
    links: [
      { label: 'What it is', to: '#about' },
      { label: 'What it provides', to: '#programmes' },
      { label: 'Grievance redress', to: '#grievance-redress' },
      { label: 'Resources', to: '/resources' },
    ],
  },
  {
    heading: 'Help',
    links: [
      { label: 'Questions', to: '#faq' },
      { label: 'Who uses it', to: '#contact' },
      { label: 'Privacy', to: '#faq' },
      { label: 'Staff sign in', to: '/login' },
    ],
  },
]
