# Access

Sign-in, two-factor authentication, permissions, account lockout and MDA data scoping.

## Where things are

| Area | Where |
| --- | --- |
| Models | `Models/`: `User`, `Mda`, `Role`, `Permission`, `MdaAccessGrant` (UUID keys) |
| Enums | `Enums/`: `RoleKey`, `PermissionAction`, `UserStatus`, `MdaType`, `MdaStatus` |
| Tokens and MFA | `Services/AuthTokenIssuer`, `Services/MfaService` (TOTP and recovery codes) |
| Permissions | `Support/PermissionRegistry`, `Services/PermissionSynchronizer`, `AccessServiceProvider` |
| Scoping | `Concerns/ScopedToMda` with the `MdaScoped` interface, which applies `Scopes/MdaScope` |
| Password rule | `Support/PasswordRules`: at least 12 characters, and not in a known data breach |
| Default password | `Services/TemporaryPasswordIssuer`: new and reset accounts get `DEFAULT_USER_PASSWORD` and must change it within `DEFAULT_USER_PASSWORD_DAYS` |
| Audit events | `Events/`: `AccountLocked`, `MfaEnrolled`, `MfaDisabled`, `MfaChallengeFailed`, `CrossMdaAccessGranted`, `CrossMdaAccessRevoked` |

## Sign-in

Sanctum bearer tokens.

- `POST /auth/login` returns one of three things:
  - a full token;
  - `mfa_required`;
  - `mfa_setup_required`, when the role forces enrolment.

  Every failure returns the same `INVALID_CREDENTIALS`, so the response never reveals
  whether an account exists.
- `POST /auth/mfa/challenge` takes a TOTP code or a one-time recovery code.
- `POST /auth/mfa/enroll`, `/auth/mfa/verify` and `/auth/mfa/disable` manage two-factor
  authentication.
- `GET /auth/me`, `POST /auth/logout` and `POST /auth/password` cover the rest.
- Only the System Administrator must use MFA. This is set per role in
  `roles.requires_mfa`. MFA secrets and recovery codes are encrypted at rest.
- **Lockout.** After `security.lockout.max_attempts` failures (default 5), the account is
  locked with exponential backoff. A locked account gets `423 ACCOUNT_LOCKED` with a
  `Retry-After` header. Login is also rate-limited.
- **Token lifetimes.** The idle timeout (the `EnforceIdleTimeout` middleware) and the
  absolute lifetime are both set in `config/security.php`.

## Permissions

- A permission is a `module.action` string. Code checks permissions, never role names.
- Routes use `->middleware('permission:user.create')`. `Gate::before` also makes
  `$user->can('user.view')` work.
- To add a permission:
  1. Register it in the module's service provider.
  2. Assign it to roles in `RolesAndPermissionsSeeder`.
  3. Run the seeder. `permissions:sync` alone creates the permission but doesn't give it
     to any role.

## Organisation types

`MdaType` is `ministry`, `department`, `agency` or `partner`. The first three are
government. `partner` is a development partner that runs its own programmes. Use
`MdaType::isGovernment()` and never list the types at a call site.

A partner organisation owns records through `owner_mda_id` like any MDA, and its staff
hold the ordinary `mda_admin` role. Scoping, duplicate checks, request-to-serve, imports
and the ledger therefore apply to it unchanged.

`Mda::funder_user_id` links a partner organisation to the Development Partner account that
funds through it. The link is for reporting only and grants no access. **Never merge the
two accounts.** The guarantee that the funder never sees beneficiary personal data
depends on them staying separate. Government may not fund a partner organisation's own
activity; `ValidatesFunding` enforces this.

`MdaFactory` builds government types only. Use `->partner()` when you need a partner
organisation.

## MDA scoping

- To scope a model, add `use ScopedToMda` and `implements MdaScoped`. The ownership
  column defaults to `owner_mda_id`; override `mdaOwnershipColumn()` to change it.
- `MdaScope` limits every query to the caller's own MDA plus any active cross-MDA grants.
  A user with `cross-mda.view` sees everything. Never repeat this logic in a controller.
- **`Mda` is scoped too.** A Development Partner has no `mda_id`, so `Mda::query()` in a
  partner request returns nothing. Any lookup that must name other organisations for that
  caller needs `withoutGlobalScope(MdaScope::class)`. Tests can miss this, because
  dashboard snapshots are built from the console, where no user is signed in.
- The System Administrator grants cross-MDA access with `POST /mda-access-grants`. Each
  grant is audited.

## Managing users and MDAs

`/mdas` and `/users` support:
- list and view;
- create and edit;
- activate and deactivate;
- for users only: suspend, force a password reset, and reset MFA.

Two rules apply:
- You can only give a user a role whose permissions are all ones you hold yourself.
- You can only place users in MDAs you can see.

Tests: `tests/Feature/Auth`, `tests/Feature/Access`.
