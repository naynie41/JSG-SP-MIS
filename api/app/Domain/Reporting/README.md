# Reporting

Dashboards, standard and custom reports, scheduled delivery, exports and the coverage map.
**Everything here is aggregate data.** No beneficiary personal data leaves through
reporting.

## Scope: the rule everything follows

`DashboardScopeResolver` places each caller in one scope:

| Scope | Who | Sees |
| --- | --- | --- |
| `state_wide` | Executive, SP Coordination, M&E Officer (`cross-mda.view`) | Every MDA |
| `mda` | MDA Admin | Their own MDA, plus active cross-MDA grants |
| `partner` | Development Partner | Only the activities they fund (`activities.funding_partner_id`) |

- **Applied explicitly.** Every query applies the scope directly, so a report gives the
  same result in a request, on the queue or on the scheduler.
- **Filters can only narrow.** `DashboardFilter` takes year, quarter, month, programme,
  LGA, ward and MDA, and is always applied on top of the scope.
- **Governance is a separate flag.** Only the System Administrator has it. It unlocks the
  administrative datasets (users, organisations, audit, imports). An Executive is
  state-wide but can never see or receive those.

## Dashboards

- **One snapshot per scope.** `DashboardMetricsService` computes all the figures.
  `RefreshDashboardSnapshots` stores them every 15 minutes.
- **Reading a snapshot.** `GET /dashboard` returns it without a filter. With a filter, the
  figures are computed live.
- **Ledger figures** come from `Benefit\Services\LedgerAggregator`.
- **Headline count.** It is **net unique beneficiaries**, never gross registrations or
  deliveries.
- **No coverage percentages.** Coverage is shown in absolute bands, because no population
  figure is loaded (Decisions §11).
- **Only recorded fields are broken down.** If a field such as disability isn't captured,
  its panel is left out, not shown empty.
- **Two agency counts.** For partners, `implementing_agencies` (they own activities) and
  `delivering_agencies` (they have recorded benefits) are different counts. Never give
  them the same label. Rows carry `kind` (`government` or `partner`).
- **No sync health for partners.** The partner view never includes sync or connector
  health (Decisions §11).

The web pages that read this are `web/src/features/executive` (Executive, also used by
oversight), `web/src/features/partner` and the MDA and admin consoles.

## Exports

`Export/` turns one `ReportData` into CSV, Excel (PhpSpreadsheet) or PDF (Dompdf, with the
State crest).

- **Small groups.** A count under `reporting.min_cell_size` is shown as "Under 5". The one
  exception is an MDA reading its own figures (`CellSizeGuard`).
- **Long PDFs.** A PDF holds about 4,000 cells. A longer report is cut, says so, and
  points the reader to CSV or Excel.
- **Masking.** `ReportData::cell()` masks any column marked `sensitive` before an exporter
  sees it.
- **Queued and audited.** Reports are generated on the queue (`Jobs/GenerateReport`), and
  the requester is notified. Generation and download are both audited.
- **Exporting a dashboard.** `GET /dashboard/export?format=csv|xlsx|pdf` exports the view
  on screen. It needs `reporting.export`, **never** `beneficiary.export` or
  `export.reveal_pii`.

## Reports

- **Standard reports** (`Reports/ReportCatalogue`): beneficiaries by LGA, benefits by
  programme, MDA or LGA, budget use, referral completion and grievance deadlines.
- **Custom reports** (`Reports/AdHoc`). `AdHocDatasetRegistry` lists the allowed datasets,
  dimensions, measures and filters. Anything not on that list is refused, so a
  personal-data column can never be selected. Definitions can be saved and re-run.
- **Scheduled reports** (`report_schedules`) run daily (`RunDueReportSchedules`) and go
  out as a secure link or an attachment. Recipients are checked against the report's
  scope when the schedule is saved **and** again when it is sent.

## Money wording

A delivered benefit is **delivery value**, shown as Allocated → Delivered → Remaining.
Never call it spent, disbursed or expenditure. JIG-SPOTS does not move money.

## Not built

Each of these needs data the system doesn't hold yet:
- population coverage percentages (needs population figures);
- targeting accuracy (needs a poverty register);
- outcome indicators (needs survey or evaluation data);
- disability and vulnerability breakdowns (the fields aren't captured);
- committed against disbursed funding (needs a grants module);
- ward boundaries and heat maps.

Keep the screens honest until that data exists.

## Permissions and endpoints

- `dashboard.view` covers the dashboards and `/gis/coverage`.
- `reporting.view` covers the catalogue, past runs and schedules.
- `reporting.export` covers generating, downloading and scheduling.

| Area | Endpoints |
| --- | --- |
| Dashboard | `GET /dashboard`, `GET /dashboard/export`, `GET /gis/coverage` |
| Standard reports | `GET /reports/catalogue`, `GET\|POST /reports`, `GET /reports/{id}/download` |
| Custom reports | `GET /reports/adhoc/datasets`, `POST /reports/adhoc/preview`, `POST /reports/adhoc` |
| Saved and scheduled | `report-definitions` (CRUD and `/run`), `report-schedules` (CRUD) |

The map and boundary loading are described in [Gis/README.md](Gis/README.md).

Demo data: `ExecutiveDemoSeeder` (run by `LocalDevSeeder`) and `PartnerDemoSeeder`.

Tests: `tests/Feature/Reporting`.
