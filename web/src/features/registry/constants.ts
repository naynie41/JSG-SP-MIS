import type { SelectOption } from '@/components/Field/SelectField'

/** Canonical option lists mirroring the backend enums (App\Domain\Registry\Enums). */

const LGA_VALUES = [
  'auyo', 'babura', 'biriniwa', 'birnin_kudu', 'buji', 'dutse', 'gagarawa', 'garki',
  'gumel', 'guri', 'gwaram', 'gwiwa', 'hadejia', 'jahun', 'kafin_hausa', 'kaugama',
  'kazaure', 'kiri_kasama', 'kiyawa', 'maigatari', 'malam_madori', 'miga', 'ringim',
  'roni', 'sule_tankarkar', 'taura', 'yankwashi',
] as const

export function titleCase(value: string): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export const LGA_OPTIONS: SelectOption[] = LGA_VALUES.map((value) => ({ value, label: titleCase(value) }))

export const GENDER_OPTIONS: SelectOption[] = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
]

/** How a person's gender reads in a list. The form above asks for the recorded value. */
export const GENDER_LABELS: Record<string, string> = { female: 'Woman', male: 'Man', other: 'Other' }

export const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'flagged', label: 'Flagged' },
]

export const HOUSEHOLD_ROLE_OPTIONS: SelectOption[] = [
  { value: 'head', label: 'Head' },
  { value: 'spouse', label: 'Spouse' },
  { value: 'child', label: 'Child' },
  { value: 'dependent', label: 'Dependent' },
  { value: 'other', label: 'Other' },
]

export const DOCUMENT_TYPE_OPTIONS: SelectOption[] = [
  { value: 'national_id', label: 'National ID' },
  { value: 'birth_certificate', label: 'Birth certificate' },
  { value: 'proof_of_residence', label: 'Proof of residence' },
  { value: 'passport_photo', label: 'Passport photo' },
  { value: 'attestation', label: 'Attestation' },
  { value: 'other', label: 'Other' },
]

/**
 * Provenance labels. `manual` is retained for HISTORICAL records only — manual
 * single-record entry was removed (Decisions §8) and the server refuses it for new
 * writes, so it should never appear on a recently-created record.
 */
export const REGISTRATION_SOURCE_LABELS: Record<string, string> = {
  manual: 'Typed in',
  excel: 'Excel file',
  csv: 'CSV file',
  kobo: 'Kobo Collect',
  odk: 'ODK',
  api: 'REST API',
  socu: 'SOCU',
  government_system: 'Government system',
}

/**
 * Where an uploaded file came from. Source is not ownership: a record mined from SOCU still
 * belongs to the first organisation to register it (Decisions §9).
 */
export const IMPORT_SOURCE_OPTIONS: SelectOption[] = [
  { value: '', label: 'Our own Excel or CSV' },
  { value: 'kobo', label: 'Our own Kobo Collect export' },
  { value: 'odk', label: 'Our own ODK export' },
  { value: 'socu', label: 'SOCU' },
  { value: 'government_system', label: 'Another government system' },
]

export const IMPORT_STATUS_LABELS: Record<string, string> = {
  mapping_required: 'Needs column match',
  pending: 'Waiting',
  processing: 'Checking',
  preview_ready: 'Ready to review',
  committing: 'Saving',
  completed: 'Completed',
  failed: 'Failed',
}

export const MATCH_BAND_LABELS: Record<string, string> = {
  exact: 'Already registered',
  probable: 'Possible match',
  none: 'No match',
}

export const RESOLUTION_LABELS: Record<string, string> = {
  new: 'New person',
  link: 'Served',
  own: 'Already yours',
  skip: 'Discarded',
}

export const SERVICE_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Declined',
}

export const COMPARATOR_OPTIONS: SelectOption[] = [
  { value: 'exact', label: 'Same' },
  { value: 'jaro_winkler', label: 'Similar spelling' },
  { value: 'levenshtein', label: 'Few letters different' },
  { value: 'phonetic', label: 'Sounds alike (Hausa)' },
  { value: 'date_proximity', label: 'Close date' },
]

export const MATCH_FIELD_OPTIONS: SelectOption[] = [
  { value: 'nin', label: 'NIN' },
  { value: 'bvn', label: 'BVN' },
  { value: 'phone', label: 'Phone' },
  { value: 'first_name', label: 'First name' },
  { value: 'middle_name', label: 'Middle name' },
  { value: 'last_name', label: 'Last name' },
  { value: 'date_of_birth', label: 'Date of birth' },
  { value: 'gender', label: 'Gender' },
  { value: 'address', label: 'Address' },
  { value: 'lga', label: 'LGA' },
  { value: 'ward', label: 'Ward' },
]

/**
 * Field name → label, derived from the matcher's own field list so the
 * adjudication comparison and the matching-rules editor never drift apart.
 */
export const MATCH_FIELD_LABELS: Record<string, string> = {
  ...Object.fromEntries(MATCH_FIELD_OPTIONS.map((o) => [o.value, o.label])),
  full_name: 'Full name',
}

export const EXACT_BEHAVIOUR_OPTIONS: SelectOption[] = [
  { value: 'confirm', label: 'Ask an officer to confirm' },
  { value: 'auto_link', label: 'Link the records automatically' },
]
