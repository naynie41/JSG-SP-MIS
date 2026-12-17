import type { SelectOption } from '@/components/Field/SelectField'
import type { ReferralStatus } from './types'

export const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  created: 'Sent',
  accepted: 'Accepted',
  rejected: 'Declined',
  more_info_requested: 'More information asked',
  in_progress: 'In progress',
  completed: 'Completed',
  closed: 'Closed',
}

/** A common need taxonomy for the raise-referral form (free text also allowed). */
export const REFERRAL_NEED_OPTIONS: SelectOption[] = [
  { value: 'Cash transfer', label: 'Cash transfer' },
  { value: 'Health service', label: 'Health service' },
  { value: 'Education support', label: 'Education support' },
  { value: 'Nutrition support', label: 'Nutrition support' },
  { value: 'Livelihood / skills', label: 'Livelihood / skills' },
  { value: 'Protection / GBV', label: 'Protection / GBV' },
  { value: 'Disability support', label: 'Disability support' },
  { value: 'Other', label: 'Other' },
]
