<?php

declare(strict_types=1);

return [

    /*
    |--------------------------------------------------------------------------
    | Account lockout (PRD FR-UAM-06, SECURITY.md §2)
    |--------------------------------------------------------------------------
    |
    | After `max_attempts` failed logins (wrong password or failed MFA) the
    | account is locked. Each subsequent lock is longer, growing by `multiplier`
    | from `decay_minutes`, capped at `max_minutes` (exponential backoff).
    |
    */

    'lockout' => [
        'max_attempts' => (int) env('AUTH_LOCKOUT_MAX_ATTEMPTS', 5),
        'decay_minutes' => (int) env('AUTH_LOCKOUT_DECAY_MINUTES', 1),
        'multiplier' => (int) env('AUTH_LOCKOUT_MULTIPLIER', 2),
        'max_minutes' => (int) env('AUTH_LOCKOUT_MAX_MINUTES', 60),
    ],

    /*
    |--------------------------------------------------------------------------
    | Default password (PRD FR-UAM-06, SECURITY.md §2)
    |--------------------------------------------------------------------------
    |
    | What every new or reset account signs in with once, before its holder has to
    | choose their own. At most 8 characters. Production has no fallback: until it is
    | set, accounts cannot be created or reset.
    |
    */

    'default_password' => env('DEFAULT_USER_PASSWORD', env('APP_ENV') === 'production' ? null : 'Welcome1'),
    // Days an unused default password keeps working. After that an administrator resets it.
    'default_password_days' => (int) env('DEFAULT_USER_PASSWORD_DAYS', 3),

    /*
    |--------------------------------------------------------------------------
    | Multi-factor authentication (PRD FR-UAM-04)
    |--------------------------------------------------------------------------
    */

    'mfa' => [
        // MFA is mandatory for privileged roles (FR-UAM-04). This switch may only
        // DISABLE that enforcement OUTSIDE production (local dev/testing) — see
        // User::mfaRequired(). In production the control is always on regardless.
        'enforce' => (bool) env('MFA_ENFORCE', true),
        'issuer' => env('MFA_ISSUER', env('APP_NAME', 'JIG-SPOTS')),
        'recovery_code_count' => (int) env('MFA_RECOVERY_CODE_COUNT', 8),
        // TOTP verification window (number of 30s steps tolerated each side).
        'window' => (int) env('MFA_WINDOW', 1),
        // Lifetime of the short-lived challenge / setup token issued during login.
        'challenge_ttl_minutes' => (int) env('MFA_CHALLENGE_TTL_MINUTES', 5),
    ],

    /*
    |--------------------------------------------------------------------------
    | Session / token lifetimes (SECURITY.md §2)
    |--------------------------------------------------------------------------
    |
    | idle_timeout_minutes: a token unused for this long is rejected & revoked.
    | absolute_lifetime_minutes: wires config('sanctum.expiration'); a token is
    | invalid this long after issue regardless of activity.
    |
    */

    'session' => [
        'idle_timeout_minutes' => (int) env('SESSION_IDLE_TIMEOUT_MINUTES', 30),
        'absolute_lifetime_minutes' => (int) env('SESSION_ABSOLUTE_LIFETIME_MINUTES', 480),
    ],

    /*
    |--------------------------------------------------------------------------
    | Rate limits (SECURITY.md §§3–5 — OWASP A04/A07)
    |--------------------------------------------------------------------------
    |
    | Per-user per-minute ceilings for the riskiest endpoint classes beyond auth:
    | exports (bulk PII egress) and write-heavy ingestion (imports, offline
    | batches, uploads). Login/MFA/intake limits are defined with the limiters.
    |
    */

    'rate_limits' => [
        'exports_per_minute' => (int) env('RATE_LIMIT_EXPORTS_PER_MINUTE', 10),
        'imports_per_minute' => (int) env('RATE_LIMIT_IMPORTS_PER_MINUTE', 12),
        // Report previews run aggregate queries but release nothing, so this sits above
        // the egress ceiling — composing a report is normal work, exporting it is not.
        'report_previews_per_minute' => (int) env('RATE_LIMIT_REPORT_PREVIEWS_PER_MINUTE', 30),
        // The public resource library, keyed on IP because there is no user. Loading
        // the page is one list call plus a thumbnail per card, so this has to sit well
        // above a per-download figure or the page breaks on first paint.
        'public_library_per_minute' => (int) env('RATE_LIMIT_PUBLIC_LIBRARY_PER_MINUTE', 120),
    ],

];
