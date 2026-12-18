# Registry

Beneficiaries and households, where they came from, and who owns them.

**There is no manual create for beneficiaries or households** (Decisions §8).
`NoManualCreateRouteTest` checks this. Records come in only by:
- bulk import;
- the REST intake;
- a sync connector.

Every one of these routes uses the same validation rules and the same provenance stamp.
You can edit an existing record, but only if your MDA owns it.

## Sources

| Source | `registration_source` | How |
| --- | --- | --- |
| Excel / CSV | `excel` / `csv` | Import pipeline |
| Kobo / ODK export | `kobo` / `odk` | Import pipeline |
| REST API | `api` | `POST /beneficiaries/intake` (see `docs/registry-intake.md`) |
| SOCU / other government systems | `socu` / `government_system` | Sync connector (`SyncEngine`) |
| Offline capture | the capturing source | `POST /sync/offline-batches` |

- `registration_source` has **no default**, and a save without it fails.
- `RegistrationSource::Manual` stays only so that old rows can still be read. It can't be
  assigned. Use `RegistrationSource::assignable()` wherever a source is offered or
  checked.

## Import flow

```
upload → profile columns → mapping_required → officer confirms the mapping
       → ParseImportBatch (validate, check duplicates) → preview → confirm → commit
```

**Mapping (Decisions §11).**
- **Identity fields are confirmed on every import.** NIN, BVN, name and phone must each
  be pointed at a column, or marked as not present. A field missing from `column_map` is
  unanswered. A field set to `null` is confirmed absent. Keep those two apart
  (`array_key_exists`, not `??`).
- **The check sits in `ParseImportBatch`**, so every upload route gets it.
- **Suggestions only.** `ColumnMapper` suggests mappings but never applies them.
- **Templates.** Saved templates pre-fill the mapping, but identity fields are still
  confirmed every time.
- **The raw file is never changed.** The mapped rows live in `import_rows.payload`.

**Every upload is tied to an activity that the importing MDA owns** (Decisions §9).
- `UploadImportRequest` refuses an upload with no activity, an unknown activity, or
  another MDA's activity.
- On commit, each new person or household is enrolled in the activity's programme.

**Two ways in, one pipeline.** The Import Center (`POST /beneficiaries/imports`) and the
activity wizard (`POST /activity-imports`) both use this flow. `OnePipelineTest` checks
it.

**Stalled imports.** Parsing runs on the queue, and a dead worker gives no error.
- `ImportBatch::processingLooksStalled()` reports `processing_stalled` when a queued batch
  hasn't changed for `registry.import.stalled_after_seconds` (default 90).
- When that happens, the page says the worker may be down and that nothing is lost.
- See [DEPLOY.md §3.2](../../../../docs/DEPLOY.md).

## Validation

- **Identity fields: name, phone, NIN, BVN.** If one is present but malformed, the
  **whole row is rejected** and nothing from it is saved. A missing NIN, BVN or phone is
  fine.
- **Other fields: date of birth, gender, address, LGA, ward.** A bad value is dropped and
  flagged, and the row still saves.
- **NIN or BVN already in the registry.** That isn't a format error. The row goes to the
  duplicate flow.
- **Counters.** The preview reports `rejected_rows` and `dropped_field_rows` separately.

## Households

Households are formed during ingestion from a household reference in the source data.
- **Reference columns:** `household_id`, `household_ref`, `household_code`, `household`
  or `hh_id`.
- **Head of household:** marked by `household_head`, `is_head`, `head` or `hh_head`.
- **The same code everywhere.** All four routes in (file import, REST intake, sync,
  offline batch) call `HouseholdIngestionService::attach()`.
- **Membership.** A person has one open membership at a time. Moving a person closes the
  old membership and keeps its history.

## Service Requests and ownership

- **First importer owns.** The first MDA to import a person owns the record.
- **Another MDA that wants to serve them** raises a Service Request
  (`POST /service-requests`, or automatically from an import). The owner accepts or
  declines, and a decline needs a reason.
- **Accepting.** The requester gets **read-only** access to the full record
  (`BeneficiaryServiceGrant`) and may enrol and deliver to the person. Without a grant,
  serving fails with `409 SERVICE_REQUEST_REQUIRED`.
- **Revoking.** The owner MDA, or the System Administrator, can revoke a grant
  (`POST /service-grants/{grant}/revoke`). Revocation is forward-only: past deliveries
  stand. It doesn't affect access that comes from an accepted referral.
- **Ownership transfer is separate.** It is the only flow that moves ownership, and the
  current owner must approve it.
- **Audit.** Requests, decisions, grants and revocations are all audited.

## Sync connectors

A connector runs with nobody watching, so its identity mapping is confirmed once, when it
is set up (`ConnectorMappingService`).

| Status | Meaning |
| --- | --- |
| `never_configured` | No mapping has been approved. The connector can't be enabled |
| `confirmed` | Syncs normally |
| `stale` | The source's fields have changed. The connector is held until the mapping is confirmed again |

Disabling a connector is always allowed. The mapping screen is
`web/src/features/sync/ConnectorMappingModal.tsx`.

## Adding a source

To add a source, write a `RegistrationSourceAdapter`. It needs two methods:
- `source()`, which returns the provenance;
- `map()`, which maps one raw record onto the standard fields.

For most sources, extend `FieldMappingAdapter`:

```php
final class GovSystemAdapter extends FieldMappingAdapter
{
    public function source(): RegistrationSource
    {
        return RegistrationSource::GovernmentSystem;
    }

    protected function idKeys(): array
    {
        return ['citizen_ref'];
    }
}
// Register it in RegistryServiceProvider::register().
```

Validation, duplicate checks and the import pipeline need no changes.

## Key classes

| Class | What it does |
| --- | --- |
| `Support/BeneficiaryRules` | The one set of validation rules |
| `Services/BeneficiaryRegistrar` | The only place a beneficiary is saved. It stamps the owner and provenance |
| `Imports/ImportRowValidator` | Sorts each row's errors into identity, dropped and duplicate |
| `Jobs/ParseImportBatch`, `Jobs/CommitImportBatch` | The queued preview and commit. Re-running them is safe |

Tests: `tests/Feature/Registry`.
