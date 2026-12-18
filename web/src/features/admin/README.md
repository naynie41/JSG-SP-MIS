# System Administrator console

The governance console at `/admin`: nine pages plus Settings, for the System Administrator
only.

- **It reuses, it doesn't rebuild.** Each section shows an existing feature and calls its
  existing endpoints. The console has no registry logic, report engine, notification path
  or permission store of its own.
- **Governance, not operations.** Never add uptime, CPU, memory, disk or queue widgets
  (Decisions §11). The console doesn't run programme delivery either.

## Access

The server checks the role (`role:system_administrator`), not a permission. A System
Administrator holds every permission, so no permission is theirs alone. The web app runs
the same check, but only to build the navigation.

## Pages

| Page | Tabs | Built from |
| --- | --- | --- |
| Overview | — | Registry figures from the dashboard, items needing attention, recent changes (`AdminSummaryService`), and a New menu for the create forms |
| Users & access | Users · Roles · Sign-ins | `UserListPage`, the role permission editor, `LoginActivityService` |
| Organizations | MDAs · Development partners | `MdaListPage`, partner accounts, `AdminOrganizationService` |
| Programme catalog | Programmes · Assign to MDAs · Approvals | `/programmes`, MDA assignments, `ProgrammeApprovalsPanel` |
| Registry | People · Data quality · Imports | Dashboard totals and every MDA's imports, read-only |
| Matching rules | Rules · Field checks · Versions | `MatchingConfigPage` and the validation rules, read-only |
| Integrations | Connected systems · Sync history | `/sync/*`. Says so when the sync engine doesn't respond |
| Reports | Dashboard · Build a report · Exports | State-wide charts and the custom report builder with administrative datasets |
| Resource library | — | `LibraryAdminPage` |

- **Shared building blocks.** Pages are built from `components/Console`, `charts.tsx`
  and `console.module.css`.
- **The URL holds the state.** The open tab is in the URL (`?tab=`), and `?new=1` opens a
  page with its create form showing.
- **Charts.** They hide small counts using the server's `min_cell_size`, and each can be
  read as a table.

## Settings

Opened from the gear icon in the top bar. It isn't in the navigation.

- **Read-only settings.** General, Sign-in policy and Registry show the configuration
  the server is running with. Nothing here can be edited, so it can't drift from the
  real configuration.
- **Notifications** holds the broadcast form and shows which channels are set up.
- **Audit and security** reads the audit log, which is read-only and can be exported.
  `/admin/audit` redirects here.
- **Your password** changes the signed-in user's password.

## Role permissions

`PUT /roles/{role}/permissions` writes the `role_permission` table. A change takes effect
on the next request and is audited as `role.permissions_updated`.

The server enforces two rules:
1. **The System Administrator role can't be edited.** Editing it could lock every
   administrator out.
2. **`export.reveal_pii` can never be given to a role.**

`beneficiary.export`, `beneficiary.access_request` and `cross-mda.view` can be granted,
but they are flagged for Data Protection Officer review.

## Broadcast

`POST /notifications/broadcast` sends one message through the normal `Notifier` to every
active user, or to users with a given role or in a given MDA. The audit entry records the
filters and the number of recipients, never the list of recipients.

## Demo data

`AdminConsoleDemoSeeder` adds what every section needs, including a suspended account and
one without MFA so the alerts have something to show. It never runs in production.

Tests: `features/admin/*.test.tsx` and `api/tests/Feature/Admin`.
