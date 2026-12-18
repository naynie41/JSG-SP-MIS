# Reference

Jigawa's 27 LGAs and their wards as lookup tables. This is shared reference data. It holds
no personal data and belongs to no MDA.

## Ward data comes from a supplied file, never from code

Ward names are loaded only from a dataset file. They are never generated, guessed or
completed from memory. A made-up ward list is worse than free text, because it looks
like an official register.

The repo includes the dataset supplied so far: `database/data/jigawa-administrative-divisions.csv`.
It covers all 27 LGAs, but 6 of them have no wards yet. To use a newer file, set
`REFERENCE_DIVISIONS_PATH` to point at it.

## Tables

| Table | Columns |
| --- | --- |
| `lgas` | `id`, `code` (unique), `name`, `state`, optional `latitude`, `longitude` and `geometry` |
| `wards` | `id`, `lga_id`, `code`, `name`, optional `latitude`, `longitude` and `geometry`. Unique on `(lga_id, code)` |

- **`code` is the join key.** It is a slug of the name (`"Birnin Kudu"` becomes
  `birnin_kudu`). The registry's `Lga` enum and `geo_boundaries.code` use the same slug.
- **A ward code is unique only within its LGA.** Ward names repeat across Jigawa, so always
  look a ward up through its LGA, never by name across the whole State.
- **Shapes live elsewhere.** They are in `geo_boundaries` (see
  [Reporting/Gis](../Reporting/Gis/README.md)). The `geometry` columns here are left empty.

## Loading

```bash
php artisan reference:load-divisions             # the configured file
php artisan reference:load-divisions path/to.csv # another file
php artisan reference:seed-lgas                  # the 27 LGAs only, no wards
```

- **Re-running is safe.** Loading updates existing rows in place.
- **Not part of `db:seed`.** `AdministrativeDivisionsSeeder` must be run on its own.
- **Activity locations depend on it.** Their migration needs the LGAs loaded first. See
  [DEPLOY.md §3.1](../../../../docs/DEPLOY.md).

### File format

The file is CSV or JSON. See
[`administrative-divisions.example.csv`](../../../database/data/administrative-divisions.example.csv).

| Column | Required | Notes |
| --- | --- | --- |
| `lga_name` | yes | Must be a Jigawa LGA |
| `ward_name` | yes | Leave blank for an LGA with no wards yet |
| `lga_code` | no | Made from `lga_name` when absent |
| `ward_code` | no | Made from `ward_name` when absent |

If ward names might ever be corrected, give a stable `ward_code`. Without one, a renamed
ward looks like a new ward plus a missing one.

### What the loader refuses

The loader checks the whole file before writing anything. It refuses a file that:
- is missing or empty;
- contains an LGA outside Jigawa;
- lists fewer than all 27 LGAs;
- gives one ward code two different names.

It doesn't enforce a total ward count. Instead it prints the number of wards per LGA, so
an LGA with none stands out. Wards that drop out of a new file are reported, never
deleted.

## Endpoints

- `GET /reference/lgas` returns every LGA with its `ward_count`.
- `GET /reference/wards?lga_id=` returns one LGA's wards.

Any signed-in user can call them. They are read-only and cached in `ReferenceDataCache`,
and a load clears the cache.

## Not done yet

`beneficiaries.lga`/`.ward` and `households.lga`/`.ward` are still text checked against
the `Lga` enum. Moving them onto these tables is a separate step, and the schema is ready
for it.

Tests: `tests/Feature/Reference`.
