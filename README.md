# JIG-SPOTS

Jigawa Social Protection Operations and Tracking System — a unified platform for
coordinating, registering, and tracking social protection beneficiaries and
benefits across MDAs.

- **Backend:** Laravel 12 (PHP 8.3), REST API only — under [api/](api/)
- **Frontend:** React + TypeScript (Vite) — under [web/](web/)
- **Data:** PostgreSQL 16 + PostGIS · **Cache/sessions:** Redis · **Queue:** RabbitMQ
- **Dev environment:** Docker Compose

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/CONVENTIONS.md](docs/CONVENTIONS.md) and [docs/SECURITY.md](docs/SECURITY.md)
for how the project is built. The product spec is [docs/jigawa-SP-MIS.md](docs/jigawa-SP-MIS.md).

---

## Prerequisites

You only need **Docker** to run the full stack:

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker
  Engine) with the Compose plugin — `docker compose version` should work.
- ~4 GB free RAM and ports `8080`, `5173`, `5432`, `6379`, `5672`, `15672` free
  (all overridable — see [Configuration](#configuration)).

PHP, Composer, and Node are **not** required on the host — they run inside the
containers. (They are only handy if you want to run tooling natively.)

---

## First-time setup

```bash
git clone https://github.com/naynie41/JSG-SP-MIS.git
cd JSG-SP-MIS
docker compose up -d --build
```

That's it. On first boot the containers automatically:

- create `api/.env` from `api/.env.example` and `web/.env` from `web/.env.example`,
- install Composer and npm dependencies,
- generate the Laravel `APP_KEY`,
- wait for PostgreSQL, then **run migrations** (which enable the PostGIS extension).

The **first** `up` takes a few minutes (image build + dependency install). Watch
progress with `docker compose logs -f api web`. Subsequent boots are fast.

> Dependencies and `APP_KEY` are generated for you. If you ever need to re-run
> these manually: `docker compose exec api composer install` and
> `docker compose exec api php artisan key:generate`.

---

## Running the stack

```bash
docker compose up -d        # start everything (detached)
docker compose ps           # check status — all services should be "healthy"
docker compose logs -f api  # follow a service's logs
docker compose down         # stop the stack (keeps data volumes)
docker compose down -v      # stop AND delete data (postgres/redis/rabbitmq, deps)
```

### Verify it's working

```bash
curl http://localhost:8080/api/v1/health
```

Expected — HTTP 200 with the standard success envelope, confirming DB
connectivity and that PostGIS is enabled:

```json
{
  "data": {
    "status": "ok",
    "service": "JIG-SPOTS",
    "environment": "local",
    "time": "2026-06-29T12:00:00+00:00",
    "checks": {
      "database": {
        "connected": true,
        "driver": "pgsql",
        "postgis": { "enabled": true, "version": "3.4.x" }
      }
    }
  }
}
```

---

## Services & URLs

| Service        | URL / endpoint                          | Notes                                  |
| -------------- | --------------------------------------- | -------------------------------------- |
| API (via nginx)| http://localhost:8080/api/v1/health     | Laravel REST API                       |
| Web (Vite)     | http://localhost:5173                   | React + TS dev server (HMR)            |
| PostgreSQL     | `localhost:5432`                        | db `spmis`, user `spmis`               |
| Redis          | `localhost:6379`                        | cache + sessions                       |
| RabbitMQ AMQP  | `localhost:5672`                        | broker                                 |
| RabbitMQ UI    | http://localhost:15672                  | login `spmis` / `change-me-rabbitmq`   |

> The dev credentials above are placeholders from `*.env.example`. **Change them
> for any non-local environment** (see [Configuration](#configuration) and
> [docs/SECURITY.md](docs/SECURITY.md)).

---

## Database: migrations & seeders

Migrations run automatically on `api` startup. To run them manually:

```bash
docker compose exec api php artisan migrate          # apply migrations
docker compose exec api php artisan migrate --seed   # apply + run seeders
docker compose exec api php artisan migrate:fresh --seed   # rebuild from scratch
```

The first migration enables the PostGIS extension, so later spatial migrations
can use geometry/geography columns.

### Seeded data

`--seed` (run automatically on first boot) creates:

- the **six roles** and their permissions (FR-UAM-01/05) — Executive, SP Coordination,
  M&E Officer, MDA Admin, Development Partner, System Administrator (MDA Officer was
  merged into MDA Admin in PRD v1.6),
- **two sample MDAs** (Ministry of Health; Ministry of Women Affairs & Social Development),
- **one System Administrator** account for first login (below),
- **sample MDA staff** (an admin + officer per sample MDA — local only), and synthetic
  **registry, programme/benefit, referral, grievance and notification** data so every
  screen has content on first run (all local/staging only; the seeders skip production).

---

## First login (seeded admin + MFA)

Open the app at **http://localhost:5173**.

| Field    | Value                                    |
| -------- | ---------------------------------------- |
| Email    | `admin@spmis.local`                      |
| Password | `ChangeMe!Admin12345`                    |

> These come from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `api/.env.example`.
> **Change them for any shared/production environment** (the seeder skips production).

The System Administrator role **requires MFA**, so on first sign-in you'll see a
**"Set up MFA"** screen with a setup key and recovery codes:

1. Add the setup key to an authenticator app (Google Authenticator, Authy, 1Password…),
   **or** generate the current code from the terminal:
   ```bash
   docker compose exec -u www-data api php artisan tinker \
     --execute="echo (new PragmaRX\Google2FA\Google2FA)->getCurrentOtp('PASTE_SETUP_KEY');"
   ```
2. Enter the 6-digit code, **save the recovery codes**, and you're in.
3. On later logins you'll get the shorter **"Two-factor check"** step (same code source).

---

## Walkthrough: manage MDAs & users

Signed in as the admin:

1. **Create an MDA** — side rail → **MDAs** → **Create MDA** (name + type). It appears in the
   scoped list; use the row menu to **Edit** or **Deactivate/Activate**.
2. **Create a user** — side rail → **Users** → **Create user**. Set name/email, **assign the MDA**
   you just created and a **role** (e.g. *MDA Admin*). They sign in with the default password. Validation errors
   from the API render inline; success shows a toast.
3. **See scoping & RBAC in action** — sign out and sign in as the new user. They only see data for
   their MDA, and the navigation only shows sections their role permits. Actions they can't perform
   are hidden. (The server enforces this regardless of the UI.)
4. **Everything is audited** — each create/edit/status change and the auth events are written to the
   append-only `audit_log` (secrets redacted, PII masked). Inspect with:
   ```bash
   docker compose exec -u www-data api php artisan tinker \
     --execute="\App\Domain\Audit\Models\AuditLog::latest('created_at')->take(10)->get(['action','entity_type','actor_id','created_at'])->each(fn(\$a)=>print(\$a->action.' '.\$a->entity_type.PHP_EOL));"
   ```

Roles/permissions and the audit log design are documented in
[api/app/Domain/Access/README.md](api/app/Domain/Access/README.md) and
[api/app/Domain/Audit/README.md](api/app/Domain/Audit/README.md).
A Phase 1 requirement-mapping checklist is in [docs/PHASE-1-CHECKLIST.md](docs/PHASE-1-CHECKLIST.md).

### Phase 2 — Beneficiary Registry & Ownership

The registry is live under **03 · Registry** in the app: register individuals and households,
manage household membership (with move + full history), search/filter the owner-scoped
beneficiary list, view a beneficiary's profile, provenance, documents and household, and run the
bulk import flow (upload → preview with row-level errors → confirm). Records enter from manual
entry, Excel/CSV, Kobo/ODK exports, and an authenticated REST intake — all through shared
validation with provenance stamping and ownership rules (owner-only edit; cross-MDA lookup reveals
only summary fields). See [api/app/Domain/Registry/README.md](api/app/Domain/Registry/README.md),
[docs/registry-intake.md](docs/registry-intake.md), and the completion checklist in
[docs/PHASE-2-CHECKLIST.md](docs/PHASE-2-CHECKLIST.md).

### Phase 3 — Duplicate Verification & Serve

A configurable duplicate check runs **before any new record is saved** — per import row against the
registry **and** against earlier rows in the same batch — and as a standalone **Duplicate search**.
Deterministic (NIN/BVN) and fuzzy (phonetic names, DOB proximity) matching produce **exact /
probable / none** bands; matches surface a **reveal** (name, owner MDA, source, LGA/Ward, status)
without exposing the full profile. An officer resolves each flagged row — **create new** (with a
justification), **link / request-to-serve**, or **skip** — and on confirm only new rows are created;
linked rows raise a **request-to-serve** routed to the owner MDA that **never transfers ownership**.
Every decision is audited. The matching rules, weights and thresholds are **admin-editable and
versioned** under **03 · Registry → Matching rules**. Candidate blocking keeps checks fast on a large
registry. See [api/app/Domain/Matching/README.md](api/app/Domain/Matching/README.md) (defaults +
tuning guide) and the completion checklist in [docs/PHASE-3-CHECKLIST.md](docs/PHASE-3-CHECKLIST.md).

> **Demo seeders (local only):** `db:seed --class="Database\Seeders\LocalDevSeeder"` adds a non-MFA
> admin plus two MDA accounts (an officer and an owning-MDA admin) so you can click the full
> resolution + serve flow; `db:seed --class="Database\Seeders\MatchFixtureSeeder"` plants a labelled,
> synthetic duplicate set across two MDAs for the Duplicate search screen.

### Phase 4 — Programmes, Activities & Benefit Ledger

Programmes come from two places: the **central catalog** (System-Administrator-owned,
readable by everyone) and an MDA's **own proposed programme**, which stays MDA-scoped and
needs System Administrator approval before any activity may use it — approval clears it
for use, it does not promote it into the catalog (PRD v1.9, FR-PRG-09). Under
**04 · Programmes** an MDA picks or proposes a programme, creates **activities** under it,
then **enrolls** individuals/households (single + bulk, with eligibility flags). Anything
carrying history is **archived, never hard-deleted** (FR-PRG-10). Officers **record benefit deliveries** (§8.3) — select
beneficiary → programme/activity → type/quantity/value/funding/date → **verify**
(field-confirmation or signature; OTP/biometric stubbed) → save — or **bulk-deliver**
from a distribution list. A serving MDA can deliver to a beneficiary it does not own.
The **benefit ledger** shows a beneficiary's complete cross-MDA history; the ledger
aggregates by programme/MDA/LGA and drives **budget allocated-vs-utilized** (forest
KPI panel). **Double-dipping** across MDAs is flagged (configurable, never blocks),
the duplicate-match reveal now shows real programmes + benefits, and **auto-route**
suggests-then-confirms a matching programme.

> **Records delivery, not payment (§2.3):** JIG-SPOTS never moves money — every
> monetary value is data (kobo, NGN). See
> [api/app/Domain/Programme/README.md](api/app/Domain/Programme/README.md),
> [api/app/Domain/Benefit/README.md](api/app/Domain/Benefit/README.md) (double-dipping
> + verification config) and [docs/PHASE-4-CHECKLIST.md](docs/PHASE-4-CHECKLIST.md).
> **Sample data (local only):** `db:seed --class="Database\Seeders\ProgrammeSampleSeeder"`
> plants programmes/activities/enrolments + cross-MDA benefits incl. a double-dipping case.

### Phase 5 — Referrals, Grievances & Notifications

Under **05 · Coordination**, an MDA **refers** a beneficiary's need to another MDA;
the receiving MDA works it through a guarded lifecycle (**accept / reject-with-reason
/ request-info / respond-info / in-progress / complete / close**) from an **inbox +
outbox** with status badges and SLA/overdue flags. An **accepted referral is itself
the authorization** for the receiving MDA to deliver and record the outcome — **no
ownership transfer and without creating a Service Request** (the referral and the
request-to-serve stay distinct and separately tracked). The **grievance desk** lets
staff log grievances on behalf of beneficiaries (categories/channels, optional link),
then **assign** and **resolve** them with notes; per-category **SLAs** flag/escalate
overdue items. Every step raises **in-app + email notifications** via the event-driven
system (shown in the top-bar **notification bell** with unread count + deep links);
**SMS/WhatsApp are stubbed and inert**. Configurable SLA windows are admin-editable
(`referral-sla.edit`, `grievance-sla.edit`) and an hourly scheduled sweep escalates
overdue items without ever auto-closing.

> See [api/app/Domain/Referral/README.md](api/app/Domain/Referral/README.md),
> [api/app/Domain/Grievance/README.md](api/app/Domain/Grievance/README.md),
> [api/app/Domain/Notification/README.md](api/app/Domain/Notification/README.md) and
> the completion checklist in [docs/PHASE-5-CHECKLIST.md](docs/PHASE-5-CHECKLIST.md).
> **Sample data (local only, in `DatabaseSeeder`):** `SampleMdaUserSeeder` adds an
> admin + officer per sample MDA; `ReferralSampleSeeder`, `GrievanceSampleSeeder` and
> `NotificationSampleSeeder` plant referrals (incl. rejected + overdue), grievances
> (incl. an escalated one) and synthetic notifications so the coordination screens
> have data on first run.

### Phase 6 — Dashboards, Reporting & GIS

Role-scoped **dashboards** (Executive state-wide, MDA own, Development Partner funded
programmes) read from a cached **aggregation layer** — registry counts, benefits +
budget utilisation, referral/grievance headlines and coverage by LGA. The **report
service** produces **CSV, Excel and branded PDF** from a **standard catalogue** and an
**ad-hoc builder** (choose dataset → columns → filters → grouping, all whitelisted and
scope-bound); reports generate on the **queue**, are **audited**, mask sensitive
fields, and can be **scheduled** for automatic delivery to scope-validated recipients
(in-app + email, secure link or attachment). The **GIS coverage map** (`06 · Reporting
→ Coverage map`) renders an LGA/Ward **choropleth** when boundaries are loaded and
**degrades to a ranked table** otherwise. Everything is **de-identified aggregate data
only** — no PII leaves via a dashboard, report or export.

> See [api/app/Domain/Reporting/README.md](api/app/Domain/Reporting/README.md) (scope
> rule, export service, catalogue, ad-hoc builder, scheduling, partner funding scope),
> [api/app/Domain/Reporting/Gis/README.md](api/app/Domain/Reporting/Gis/README.md)
> (GeoJSON boundary format + how to source Jigawa boundaries) and the completion
> checklist in [docs/PHASE-6-CHECKLIST.md](docs/PHASE-6-CHECKLIST.md).
> **Sample data (local only):** `ReportingSampleSeeder` adds a funded Development
> Partner, Jigawa's real 27 LGA boundaries (so the map draws the state), and warms
> dashboard snapshots. The boundaries ship at
> `api/database/data/jigawa-lga-boundaries.geojson` (geoBoundaries/GRID3, CC BY 4.0);
> reload or replace them with `php artisan gis:load-boundaries lga <file.geojson>`.

#### Phase 6E — Executive Reporting Suite

The **executive view** (Overview · Programmes · People · Agencies · Map, in
`web/src/features/executive`) on the Phase 6 aggregation layer + map, written for readers
who visit rarely and read for a minute. **Net-unique** beneficiaries is the
headline (distinct from gross deliveries); everything is **read-only, aggregate-only,
no PII**. **Cross-cutting filters** (year/quarter/month · programme · LGA · ward · MDA)
narrow every metric/chart/map within scope (live recompute when filtered);
each programme has its own page and each area its own panel; **Present** on the Overview
turns the same figures into a full-screen briefing, one finding to a slide (arrow keys,
Home, End, Esc); groups under the server's `min_cell_size` read "Under 5", and no bar,
share or map shade gives the count away;
**PDF/Excel/CSV export** of the current view is aggregate-only and gated by
`reporting.export`; and **role tiering** (statewide / operational / partner) is enforced
server-side. Coverage is **absolute-count banded** (no %/index); only **captured**
demographics are shown; omitted panels are absent with inert `deferred` slots for later.

> `Database\Seeders\ExecutiveDemoSeeder` (chained from `LocalDevSeeder`) adds a rising
> 10-month history + sync health + a duplicate case so every panel and chart
> renders. Details + deferred-item switch-on conditions:
> [api/app/Domain/Reporting/README.md](api/app/Domain/Reporting/README.md) §Phase 6E and
> the completion checklist in [docs/PHASE-6E-CHECKLIST.md](docs/PHASE-6E-CHECKLIST.md).

#### Phase 6P — Funding Partner Reporting Suite

A 5-tab **Development-Partner** view (Overview · Programmes & Results · Registry ·
Coordination · Investment Map), the funder-facing analog of 6E. Everything is
**read-only, aggregate-only, no PII**, and **activity-precise** — scoped to the
activities the partner funds (`activities.funding_partner_id`), so a partner sees **only
their own funded data**. Money is **DELIVERY VALUE** on an **Allocated → Delivered →
Remaining** lifecycle — never treasury expenditure, and no committed/disbursed/grant/audit
data is shown or faked. Coverage is **absolute**; only **captured** demographics show;
M&E is **outputs-only** (Outcomes→Impact is a greyed external slot). The headline
**programme-overlap** detector surfaces the same catalog programme funded/run in the same
LGA by different funders/MDAs. **Filters, drill-down, PDF/Excel/CSV export** (aggregate,
gated by `reporting.export` — never PII) and **role tiering** all work within funded scope.

> `Database\Seeders\PartnerDemoSeeder` seeds two partners funding overlapping programmes
> in a shared LGA via different MDAs so every tab, the overlap detector and the map render
> (`php artisan db:seed --class=PartnerDemoSeeder`). Details + deferred-item switch-on
> conditions: [api/app/Domain/Reporting/README.md](api/app/Domain/Reporting/README.md)
> §Phase 6P and the checklist in [docs/PHASE-6P-CHECKLIST.md](docs/PHASE-6P-CHECKLIST.md).

### Phase Admin — System Administrator Console

A governance console at **`/admin`**, gated to the **System Administrator** role
server-side. Nine pages — Overview · Users & access · Organizations · Programme catalog ·
Registry · Matching rules · Integrations · Reports · Resource library — plus a
**Settings** page, which holds the audit log, reached from the gear affordance (not a nav
link).

It is a **composition layer**: every section renders an existing feature module and
drives an existing endpoint, so there is one source of truth and no duplicated logic.
Reports add administrative datasets to the **Phase 6** ad-hoc engine rather than running
a second one; Integrations composes the **Phase 7** sync engine when it answers and
shows a clean pending state when it does not; broadcasts go out through the **Phase 5**
notifier. Settings is a **read-only projection of the effective configuration** — each
row names the env var or config key that sets it — so the console keeps no settings
store of its own and can never drift from the running deployment.

The two controls the console owns are the **permission matrix editor** (role × module ×
action, writing the existing `role_permission` pivot, audited) and **system
broadcasts**. Per `docs/SECURITY.md`, `export.reveal_pii` can never be granted to a role
and the System Administrator role is not editable; sensitive grants such as
`beneficiary.export` are allowed but flagged for DPO sign-off and recorded separately in
the audit entry.

It is **governance, not operations** — no uptime/CPU/memory/queue widgets — and it does
not run programme delivery.

> `Database\Seeders\AdminConsoleDemoSeeder` seeds an admin plus representative MDAs,
> staff, partners, programmes and import history (with duplicate-review rows) so every
> section renders (`php artisan db:seed --class=AdminConsoleDemoSeeder`). Details:
> [web/src/features/admin/README.md](web/src/features/admin/README.md) and the checklist
> in [docs/PHASE-ADMIN-CHECKLIST.md](docs/PHASE-ADMIN-CHECKLIST.md).

---

## Public resource library

A **Resources** page at **`/resources`**, open to anyone — no account, no login. Policies,
guidelines, tools and reports, each either a downloadable document or a link elsewhere,
searchable and filterable by category, with a pinned *Key Content* band. The System
Administrator publishes them from the tenth console section at **`/admin/library`**.

It is the only part of JIG-SPOTS that serves content without authentication, so the boundary is
explicit rather than implied:

- only **published** resources are served — a draft or withdrawn item is unreachable even by
  its id, and so is its thumbnail;
- the public response is a **separate class** from the administrative one, so internal fields
  cannot leak through a forgotten condition;
- uploads are restricted by **extension and content type** to document formats. HTML, SVG and
  XML are refused: this endpoint has nobody authenticated in front of it, and a document that
  renders from the State's own origin is a stored-XSS vector whatever headers accompany it;
- files are stored on the **private** disk and streamed as attachments, never served
  statically — which is also what makes withdrawal immediate rather than advisory;
- both public endpoints are rate-limited by IP.

Withdrawing a resource **archives** it, keeping the record and its download count; deletion is
reserved for something added in error. Categories are configuration
(`api/config/library.php`), not a table, so adding one is a config change and a deploy.

> **No malware scanning exists in this stack** — administrator-only upload is the control, and
> that is a recorded, accepted risk. See PRD §7.14 (FR-RES-01..05) and `docs/SECURITY.md`.
> A release carrying this feature must run `RolesAndPermissionsSeeder`, not just the migration:
> `permissions:sync` creates the permission rows but does not attach them to the role.

---

## MDA console

The delivery workspace for an implementing agency — **six task-based modules** (Overview,
Programmes, Beneficiaries, Service Delivery, Duplicate Resolution, Reports) plus a header
carrying notifications and Settings.

**One role operates it** — MDA Admin. (MDA Officer was merged into it in PRD v1.6, its
permissions already being a strict subset.) The rail is still built once and gates each
item on **permission**, not role name, which is what let the merge happen without
touching navigation. Everything is scoped on the server regardless of what the UI renders.

**Two kinds of organisation work in it.** A government MDA, and a **partner organisation**
— a development partner that implements its own programmes (PRD §6.6, FR-UAM-08). A
partner's staff hold the same MDA Admin role against an organisation of type `partner`,
own records through the same `owner_mda_id`, and are therefore scoped, duplicate-screened
and audited identically. Only the words differ: `workspaceIdentity()` derives the
workspace name, the role label and the noun for "your …" from the signed-in user's
organisation type, so Save the Children reads *Partner workspace / Partner Admin / scoped
to your organisation* while a ministry sees exactly what it always saw. The role key is
unchanged — this is display, not permissions.

> This is deliberately **not** the same account as that partner's **funder** login. The
> funder account is read-only, funded-scope and never sees beneficiary PII; the whole
> guarantee rests on the two being separate. `mdas.funder_user_id` links them for
> reporting only. Government may not fund a partner organisation's own activity
> (FR-PRG-11).

Like the administration console it is a **composition layer**: each module arranges
screens that already exist — Phase 2 registry, Phase 3 matching, Phase 4 programmes and
benefits, Phase 5 referrals and notifications, Phase 6 reporting — and adds no second
data path. Three rules it holds to: there is **no manual beneficiary create** anywhere
(records enter only through an activity-bound upload, so every one carries provenance);
**Create Activity and Upload are single flows with several entry points** (the same
wizard, and the same parse → screen → commit pipeline whether a file arrives inline in
the wizard or through the Import Center); and **duplicate adjudication is offered only
on probable matches** — an exact identifier hit is a settled duplicate, refused
server-side with `ADJUDICATION_NOT_ALLOWED`.

The one endpoint the console adds is `GET /mda/action-required`: live, directional
"awaiting me" counts, which the 15-minute dashboard snapshot cannot express. It returns
counts only.

> `Database\Seeders\MdaConsoleDemoSeeder` seeds an MDA with participated programmes,
> activities that do and do not register beneficiaries, imported beneficiaries and
> households, delivered benefits, referrals both ways, request-to-serve both ways and a
> duplicate case — plus the staff accounts — so every module renders
> (`php artisan db:seed --class=MdaConsoleDemoSeeder`). Synthetic only. Details:
> [web/src/features/mda/README.md](web/src/features/mda/README.md) and the checklist in
> [docs/PHASE-MDA-CHECKLIST.md](docs/PHASE-MDA-CHECKLIST.md).

---

## Running tests, lint & static analysis

```bash
# --- Backend (Laravel) ---
docker compose exec -u www-data api php artisan test          # PHPUnit suite
docker compose exec -u www-data api ./vendor/bin/pint --test  # code style (lint)
docker compose exec -u www-data api ./vendor/bin/phpstan analyse --memory-limit=512M  # static analysis (Larastan lvl 5)
# convenience: run all three
docker compose exec -u www-data api composer check

# --- Frontend (React) ---
docker compose exec web npm run test        # Vitest + Testing Library
docker compose exec web npm run lint        # oxlint
docker compose exec web npx tsc -b          # TypeScript typecheck
docker compose exec web npm run build       # production build
```

All of the above should be green on a fresh clone.

---

## The queue worker

The `worker` service runs `php artisan queue:work rabbitmq` and processes jobs
(bulk imports, duplicate matching, notifications, sync). Inspect queues in the
RabbitMQ UI at http://localhost:15672. Restart the worker after changing job
code: `docker compose restart worker`.

---

## Configuration

Configuration is via environment files (never commit real secrets — only the
`*.env.example` templates are tracked):

- **API:** [api/.env.example](api/.env.example) — DB, Redis, RabbitMQ, CORS,
  Sanctum, app settings.
- **Web:** [web/.env.example](web/.env.example) — `VITE_API_BASE_URL`, app name.

Compose ports and dev credentials can be overridden with a **root `.env`** file
(read automatically by Docker Compose), e.g.:

```dotenv
API_HTTP_PORT=8081
WEB_PORT=3000
POSTGRES_PASSWORD=use-a-strong-password
RABBITMQ_PASSWORD=use-a-strong-password
```

If you change `POSTGRES_PASSWORD` / `RABBITMQ_PASSWORD` at the compose level,
update the matching values in `api/.env` so the API can connect.

Security defaults: `APP_DEBUG=false`, strict CORS allowlist
(`CORS_ALLOWED_ORIGINS`), and baseline security headers on every API response.
Review [docs/SECURITY.md](docs/SECURITY.md) before deploying anywhere real.

---

## Troubleshooting

- **A service isn't `healthy`** — first boot installs dependencies; give it a few
  minutes and check `docker compose logs -f <service>`.
- **`/api/v1/health` returns 503** — the API can't reach PostgreSQL. Confirm the
  `postgres` service is healthy and that `DB_PASSWORD` in `api/.env` matches
  `POSTGRES_PASSWORD` used by the `postgres` container.
- **Port already in use** — override the port via the root `.env` (see above).
- **Reset everything** — `docker compose down -v && docker compose up -d --build`.
