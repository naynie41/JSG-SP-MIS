# System Administrator console

The governance surface for the platform: nine pages plus Settings, all behind a single
role.

**It is a composition layer, not a module.** Every section renders an EXISTING feature
module and drives an EXISTING endpoint. The console owns no registry logic, no report
engine, no notification path, no permission store. Where a source module does not exist
yet, the section says so rather than inventing one.

**It is governance, not operations.** No uptime, CPU, memory, disk, queue-depth or
other infrastructure widget appears anywhere in it. Those belong to the deployment's
monitoring, not to a social-protection MIS. Nor does it run programme delivery —
registering beneficiaries, paying benefits and handling grievances stay in their own
modules, where MDA scoping applies.

## Access

Gated by ROLE, server-side: `role:system_administrator` (`Http/Middleware/CheckRole`).
Permission gating would not work here — a System Administrator implicitly holds *every*
registered permission, so no permission is exclusive to them. The web shell mirrors the
same check for navigation, but the server is the authority.

## Sections → source phases

| Page | Tabs | Composes | Source phase |
| --- | --- | --- | --- |
| **Overview** | — | Registry figures from the scoped dashboard (the same source as Reports), what needs attention, accounts and recent changes from `AdminSummaryService`. The New menu opens the existing create flows | 1–6 (read-only roll-up) |
| **Users & access** | Users · Roles · Sign-ins | `UserListPage`, the role permission editor (`AdminRolesPanel`), `LoginActivityService` (projected from the audit log) | Phase 1 (FR-UAM-01/03/05) |
| **Organizations** | MDAs · Development partners | `MdaListPage`, partner user accounts, the `AdminOrganizationService` roll-up | Phase 1 + Phase 4 |
| **Programme catalog** | Programmes · Assign to MDAs · Approvals | `/programmes` with its usage counts, MDA assignments, `ProgrammeApprovalsPanel` | Phase 4 / v1.3 (Decisions §10) |
| **Registry** | People · Data quality · Imports | Dashboard aggregates and every MDA's import batches, READ-ONLY | Phase 2 + Phase 3 |
| **Matching rules** | Rules · Field checks · Versions | `MatchingConfigPage` (the versioned, audited engine) and `BeneficiaryRules`, read-only | Phase 3 (FR-REG-05) |
| **Integrations** | Connected systems · Sync history | `/sync/*`; says so when the sync engine does not answer | Phase 7 (runtime-detected) |
| **Reports** | Dashboard · Build a report · Exports | State-wide charts over the scoped dashboard, and the Phase 6 ad-hoc engine with the administrative datasets | Phase 6 (FR-RPT-03/04) |
| **Resource library** | — | `LibraryAdminPage` | FR-RES-02/03 |

Pages are built from `components/Console` (page head and tabs, list, panels, empty and
error states), `charts.tsx` and `console.module.css`. The open tab is in the URL
(`?tab=`), and `?new=1` opens a page with its create form showing.

Charts suppress small counts with the server's `min_cell_size` and each one can be read
as a table.

## Settings

Reached from the gear in the top bar. It is deliberately **not** a navigation link.

- **General**, **Sign-in policy**, **Registry** — read-only projections of the running
  configuration. Identity-field rules are LOCKED (Decisions §9) and privacy flags are
  DPO-owned, so neither is offered as a control. **There is no console settings store**:
  nothing here can drift from what the deployment is running.
- **Notifications** — the broadcast form, and channel availability asked of each
  registered channel, so a stubbed SMS/WhatsApp provider reports itself as not set up.
- **Audit and security** — `AuditQueryService` over the immutable hash-chained log
  (FR-AUD-01), read-only, with export through the Phase 6 exporters. `/admin/audit`
  redirects here.
- **Your password** — the existing change-password flow.

The audit log and the password form work even when the settings themselves cannot be read.

## Role permissions

Under Users & access → Roles.

`PUT /roles/{role}/permissions` → `Access/Services/RolePermissionService` writes the
existing `role_permission` pivot that `User::permissionKeys()` reads, so a saved change
is in force on the next request. Audited as `role.permissions_updated` with the granted
and revoked keys.

Two SECURITY.md invariants are enforced **server-side**, and travel with the matrix so
the UI renders the rule rather than restating it:

1. The **System Administrator role is not editable** — it holds every permission
   implicitly, and editing it would let an administrator lock every administrator out.
2. **`export.reveal_pii` is never bundled into a role.** Unmasking NIN/BVN stays a
   System-Administrator-only capability; granting it to a role is a DPO decision under
   NDPA/NDPR.

Grants that carry a DPO obligation (`beneficiary.export`, `beneficiary.access_request`,
`cross-mda.view`) are permitted but flagged in the UI and recorded separately in the
audit entry, so a periodic export-permission review can find them.

## System broadcast

`POST /notifications/broadcast` → `Notification/Services/BroadcastService` builds one
`NotificationMessage` and hands it to the existing `Notifier`, so channel availability
and each recipient's preferences apply exactly as they do for a domain event. Audience
is active users, optionally narrowed by role or MDA; the audit entry records the filters
and a recipient COUNT, never a recipient list.

## Demo data

`Database\Seeders\AdminConsoleDemoSeeder` — reuses the existing seeders (roles, admin,
MDAs, staff, programmes, registry, partners) and adds only what none of them cover:
import batches across sources and outcomes with duplicate-review rows, plus a suspended
and an MFA-less account so the governance KPIs and alerts are not uniformly green. Never
runs in production; idempotent.

## Tests

| Concern | Test |
| --- | --- |
| Role gating, nav, overview figures, New menu routing, no infra widgets | `AdminConsole.test.tsx`, `AdminConsoleTest` |
| Section composition (each renders its source module) | `AdminAccessPage.test`, `AdminOrganizationPage.test`, `AdminCatalogPage.test`, `AdminRegistryPage.test`, `AdminMatchingPage.test`, `AdminAuditPanel.test`, `AdminAssignmentsPanel.test`, `LibraryAdminPage.test` |
| Reports reuse the Phase 6 engine; admin datasets gated to governance scope | `AdminReportsPage.test.tsx`, `AdminReportTest` |
| Integrations wired + stubbed paths | `AdminIntegrationsPage.test.tsx`, `DataSyncTest` |
| Settings projection, broadcast | `AdminSettingsPage.test.tsx`, `ConsoleSettingsTest` |
| Role permission editor | `AdminAccessPage.test.tsx`, `ConsoleSettingsTest` |
| LGA map classes and labels | `lgaScale.test.ts` |
| Demo seeder | `ConsoleSeederTest` |
