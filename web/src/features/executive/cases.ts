import { plural } from '@/lib/utils/text'
import type { OutcomePart } from './charts'
import type { ExecutiveModel } from './model'

export interface Cases {
  title: string
  /** On a slide, where the heading has less room. */
  short: string
  empty: string
  total: number
  parts: OutcomePart[]
  note?: string
}

const average = (what: string, value: number | null, unit: string) =>
  value === null ? undefined : `${what} took ${plural(value, unit)} on average`

/** Cases agencies handle for each other or for the public, and how each kind ended. */
export function casesOf({ referrals, requests, complaints }: ExecutiveModel): Cases[] {
  return [
    {
      title: 'Referrals between agencies',
      short: 'Referrals',
      empty: 'No referrals yet',
      total: referrals.total,
      parts: [
        { label: 'Completed', value: referrals.completed, tone: 'good' },
        { label: 'Overdue', value: referrals.overdue, tone: 'bad' },
        { label: 'Other', value: Math.max(0, referrals.total - referrals.completed - referrals.overdue), tone: 'open' },
      ],
      note: average('A completed referral', referrals.days, 'day'),
    },
    {
      title: 'Requests to support people from another agency',
      short: 'Requests to support people',
      empty: 'No requests yet',
      total: requests.total,
      parts: [
        { label: 'Approved', value: requests.accepted, tone: 'good' },
        { label: 'Declined', value: requests.declined, tone: 'bad' },
        { label: 'Waiting', value: requests.pending, tone: 'open' },
      ],
      note: average('An answer', requests.hours === null ? null : Math.round(requests.hours), 'hour'),
    },
    {
      title: 'Complaints',
      short: 'Complaints',
      empty: 'No complaints yet',
      total: complaints.total,
      parts: [
        { label: 'Within the time allowed', value: Math.max(0, complaints.total - complaints.late), tone: 'good' },
        { label: 'Took too long', value: complaints.late, tone: 'bad' },
      ],
      note: average('An answer', complaints.days, 'day'),
    },
  ]
}
