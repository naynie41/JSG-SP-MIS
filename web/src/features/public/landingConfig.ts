/**
 * Configuration points for the public pages.
 *
 * Everything here is STATIC. The landing page is served to anonymous visitors and reads
 * nothing from the API: no beneficiary counts, no coverage figures, no programme totals.
 * Under NDPA/NDPR an unauthenticated visitor is entitled to know what the system is for,
 * not what is in it.
 */

/** Where the sign-in actions go. The auth page owns everything past this point. */
export const LOGIN_PATH = '/login'
