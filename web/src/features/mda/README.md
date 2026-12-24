# MDA console

The workspace an MDA uses to deliver its programmes. It has six modules, plus a header
with notifications and Settings.

- **It reuses, it doesn't rebuild.** Each page arranges existing lists, forms and hooks.
  The look comes from `components/Console` and `features/console`, which the admin
  console shares.
- **It adds one endpoint:** `GET /mda/action-required` (see below).
- **The server scopes everything to the caller's MDA.** The client never decides scope.

## Access

There is one MDA role, `mda_admin`. Even so, each navigation item is shown or hidden by
**permission**, never by role name. `MdaLayout` also checks the role, but only so the
right console opens; every endpoint has its own permission check.

User administration belongs to the System Administrator. An MDA can see its own users and
nothing more.

## Modules

| Module | Built from |
| --- | --- |
| Overview | The MDA's dashboard, `GET /mda/action-required`, the duplicate queue, unfinished uploads, benefit flags, recent notifications, and a New menu |
| Programmes | The MDA's assigned and own programmes, `ActivityTable`, `ProgrammeFormModal`, `ActivityFormModal` |
| Beneficiaries | People, Households and Uploads; `UploadModal`, `EditBeneficiaryModal` |
| Service delivery | Deliveries, double benefits, referrals, grievances, service requests |
| Duplicates | `MatchDialog`, `ResolveRowControls`, bulk decisions, `PersonCheck` |
| Reports | `MdaReportsDashboard`, the monthly report, the report builder, report history |
| Settings (gear icon) | Profile, change password, notification preferences |

Record pages (`/beneficiaries/:id`, `/households/:id`, `/imports/:id`) are shared with
the other roles.

## Government MDAs and partner organisations

A partner organisation's staff use this console with the same role. Only the wording
changes, and it all comes from `workspaceIdentity.ts`.
- **Your own organisation:** never write "MDA". Use `identity.org` or
  `identity.orgLabel`.
- **Another organisation:** call it an **agency**, since it may be an NGO.
- **Display only.** The role key and permissions don't change.

## Rules this console must keep

- **No manual beneficiary create.** People come in only through an upload tied to an
  activity (Decisions §8).
- **One flow for each task, wherever it starts.**
  - Create Activity always opens the same wizard.
  - An upload goes through the same pipeline whether it starts in the wizard or in
    Uploads.
- **Only probable matches are adjudicated.** For an exact match, the only choices are
  discard and serve. The server enforces this with `ADJUDICATION_NOT_ALLOWED`.
- **Names, not IDs.** A record the reader can't see shows "Name not available", never its
  ID.
- **A failed count isn't zero.** If Needs attention can't load, it says so.
- **Ownership never moves.** A referral or an accepted request-to-serve gives access, not
  ownership.
- **The State catalog is never edited here.** An MDA may create its own programme, which
  the System Administrator must approve (Decisions §10).
- **Delivery value isn't spending.** Never write "spent", "disbursed" or "expenditure".

## Why `GET /mda/action-required`

The dashboard snapshot is up to 15 minutes old, and its referral figures count both
directions. "Waiting for me" has to be live and only count items sent to this MDA. The
endpoint returns **counts only**. Decisions on requests and referrals refresh it.

## Demo data

```
php artisan db:seed --class="Database\\Seeders\\MdaConsoleDemoSeeder"
```

The seeder adds synthetic data so every module shows something. It only runs locally or
on staging.

Tests: `features/mda/*.test.tsx`, `api/tests/Feature/Access/MdaRoleMatrixTest`.
