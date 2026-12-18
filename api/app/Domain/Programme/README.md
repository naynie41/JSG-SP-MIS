# Programme

Programmes, the activities under them, and enrolment. The benefit ledger and budgets are
in the [Benefit domain](../Benefit/README.md).

JIG-SPOTS records that a benefit was delivered and **never moves money**. Every budget and
value is stored as data, in kobo.

## Two kinds of programme

The full rules are in Decisions §10.

- **Central catalog programme.** It has no owner (`owner_mda_id` is NULL). Only the System
  Administrator creates it, and no MDA can edit or archive it. It holds type-level
  details only: name, objective, type (household or individual), category and standard
  eligibility.
- **An MDA's own programme.** It is owned by that MDA, no other MDA can see it, and it
  starts as `pending`.
  - The MDA submits it.
  - The System Administrator approves it or rejects it with a reason
    (`/programmes/{id}/submit`, `/approve`, `/reject`).
  - The MDA can edit and resubmit while the decision is open, but not after approval.
  - Approval allows the programme to be used. It does not add it to the catalog.

**Budget, funding source and targets belong to the activity, not the programme.**

## Assignment: which programmes an MDA may run

An MDA may only start work under a catalog programme that has been **assigned** to it.
The System Administrator or SP Coordination assigns programmes with
`GET/PUT /mdas/{mda}/programmes`. There is no self-service and no request queue.

- Assignment is not ownership. One catalog programme can be assigned to many MDAs.
- The rule is enforced only on **new** work, in `IsRunnableProgramme`: creating an
  activity, both import paths, and auto-route. `IsAvailableProgramme` does not check it,
  so benefits to people already enrolled still go through after an assignment is
  withdrawn.
- **Withdrawing an assignment fails** (`409 PROGRAMME_ASSIGNMENT_IN_USE`) while the MDA
  has a draft or active activity under the programme.
- **An MDA with nothing assigned** cannot create an activity or run an import. The screens
  explain why.
- **Oversight roles and partner organisations are never limited by assignment.**
- `mda_programme.source` records where an assignment came from:
  - `inventory`: the seeded list;
  - `derived`: inferred from an existing activity;
  - `mda`: the MDA's own approved programme;
  - `assignment`: chosen by an administrator.
- In tests, `ActivityFactory::forProgramme()` creates the assignment it needs.
  `Tests\Concerns\AssignsProgrammes` sets assignments up directly.

## Activities

An activity is owned by an MDA (`owner_mda_id`, scoped) and created by MDA Admins under a
programme assigned to them. It holds:
- location;
- schedule;
- budget and funding source;
- period and target;
- any activity-level eligibility.

The wizard asks **"Does this activity involve beneficiaries?"**
- **No:** the activity saves on its own.
- **Yes:** a target count is required, and so is an upload. The upload goes through
  validation and the duplicate check before anything is saved. If the target and actual
  counts differ, the wizard warns but does not block.

### Location is a set

An activity can cover several LGAs, and several wards in each. These are stored in
`activity_locations`; a row with `ward_id` NULL means the whole LGA.

- **Writes.** `ActivityLocationService::sync()` replaces the whole set. Leaving
  `locations` out of a request leaves the set unchanged.
- **Checks.** Each ward must belong to the LGA it was submitted under, because ward names
  repeat across Jigawa (`ValidatesLocationSet`).
- **What it means.** The location is a plan. Uploaded beneficiaries are not checked
  against it.
- **Filtering.** `Activity::scopeDeclaredIn()` is the one area filter. A ward filter also
  matches activities that declared the whole LGA.
- **Area figures.** An activity counts in full under each area it declares. **Never add
  area figures together to get a State total.**
- **Deploying to an old database.** The location migrations need the LGA and ward
  reference data loaded between them. See
  [DEPLOY.md §3.1](../../../../docs/DEPLOY.md).

## Enrolment

- The enrolling MDA owns the enrolment (`mda_id`), whoever owns the beneficiary.
- **Enrolling someone another MDA owns** needs an accepted Service Request or an accepted
  Referral. Otherwise it fails with `409 SERVICE_REQUEST_REQUIRED`.
- **Type must match.** Individual programmes enrol people and household programmes enrol
  households. Otherwise it fails with `422 TYPE_MISMATCH`.
- **Eligibility only flags by default.** When `enforce_eligibility` is on, someone who
  isn't eligible is refused with `422 INELIGIBLE`.
- **One open enrolment per programme and person.** A second fails with
  `409 ENROLLMENT_EXISTS`, or is skipped in bulk.

## Auto-route

`ProgrammeMatcher` suggests programmes that fit a person
(`GET /beneficiaries/{id}/routing-suggestions`). Nothing is assigned until someone
confirms (`POST /beneficiaries/{id}/routing-assignments`). That step is audited and never
changes ownership.

## Archive, never delete

Programmes and activities have no DELETE endpoint. Use `/archive` and `/unarchive`
instead. You can't archive a programme while draft or active activities run under it.
Archived records stay for history; `withArchived()` brings them back into a query.

## Permissions

- MDA Admin has view, create and edit on `programme`, `activity` and `enrollment`. These
  cover only its own programmes and the catalog programmes assigned to it.
- `programme.approve` belongs to the System Administrator.
- SP Coordination also has `programme.create` and `programme.edit`.
- The other oversight roles and Development Partner can only view.

Tests: `tests/Feature/Programme`.
