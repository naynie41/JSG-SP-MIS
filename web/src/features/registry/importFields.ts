/** The fields a file's columns are matched to, in words. */
export const FIELD_LABELS: Record<string, string> = {
  // One combined name column, split into first/last on the way in. Named so it is
  // obviously an alternative to the two below rather than a third name field.
  full_name: 'Full name, in one column',
  first_name: 'First name',
  middle_name: 'Middle name',
  last_name: 'Last name',
  nin: 'NIN',
  bvn: 'BVN',
  phone: 'Phone',
  date_of_birth: 'Date of birth',
  gender: 'Gender',
  address: 'Address',
  lga: 'LGA',
  ward: 'Ward',
  household_ref: 'Household reference',
  household_role: 'Household role',
  household_head: 'Household head',
  original_record_id: 'ID in the source file',
}
