# Matching

Duplicate checking. A duplicate check runs before any new beneficiary is saved:
- for each import row, against the registry;
- against earlier rows in the same file.

The same engine runs the standalone duplicate search.

## Where things are

| Piece | What it does |
| --- | --- |
| `Models/MatchingConfig` | A versioned config: decisive identifiers, weighted fuzzy fields and thresholds. Exactly one version is active |
| `Services/MatchingConfigService` | Reads the active config. `publish()` adds a new version and keeps the history |
| `Contracts/MatchScorer` | The scoring interface. Bind a different scorer in `MatchingServiceProvider` |
| `Scoring/RuleBasedMatchScorer` | The built-in scorer |
| `Scoring/Comparators/*` | `exact`, `jaro_winkler`, `levenshtein`, `phonetic`, `date_proximity` |
| `Engine/MatchingEngine` | Scores a candidate against existing records and assigns a band |
| `Engine/DuplicateCascade` | Runs the ordered check described below |
| `Registry/Services/CandidateGatherer` | Fetches only records that share an indexed key with the candidate |
| `Registry/Services/BatchDuplicateScreener` | Screens each import row against the registry and earlier rows |

## The ordered check

The default is: exact NIN, then exact BVN, then fuzzy name and phone.
- The check **stops at the first exact match**.
- A stage is skipped when the person has no value for that identifier.

The order, fields, weights and thresholds all come from the config. Don't hard-code
them (Decisions §9).

## Bands

| Band | When |
| --- | --- |
| **exact** | A decisive identifier matched, or the score reached `auto_accept_threshold` |
| **probable** | The score reached `review_threshold`. An officer decides whether it is the same person |
| **none** | The score was below `review_threshold` |

- **How the score works.** The score is a weighted average of the field similarities,
  divided by the total weight, so it always stays between 0 and 1.
- **Explanations.** Each result explains itself by field name and comparator, never by
  value.
- **Nothing merges on its own.** The engine only reports matches.
- **Only probable matches are adjudicated.** An exact match is settled, and the officer
  chooses only between discarding the row and serving the person.

## Defaults

`MatchingConfigSeeder` sets these.

| Setting | Default |
| --- | --- |
| Decisive identifiers | `[nin]`, `[bvn]` |
| Fuzzy weights | last name .25 (phonetic), first name .15 (phonetic), date of birth .20 (date proximity), phone .20, LGA .05, ward .05, address .10 (Jaro-Winkler) |
| `review_threshold` | 0.75 |
| `auto_accept_threshold` | 0.92 |
| `exact_match_behaviour` | `confirm`, so a person confirms exact matches |

## Tuning

The System Administrator edits the config in the console under **Matching rules**, or
through `PUT /matching/config`. Publishing creates a new version and never changes the
current one. Every change is audited.

- **Too many false matches:** raise `review_threshold`, or lower the weight of LGA and
  ward.
- **Missing real duplicates:** lower `review_threshold`, or raise the name and date of
  birth weights.
- **Use `auto_link` only for decisive identifiers.** It skips the human confirmation.

Check any change against the labelled test set:

```bash
docker compose exec api php artisan test tests/Feature/Matching/DuplicateAccuracyTest.php
```

`MatchFixtureSeeder` loads the same synthetic set for trying the screens.

## Performance

`CandidateGatherer` never scans the whole registry. It fetches only records that share
NIN, BVN, phone, or a phonetic surname plus birth year, and it caps how many it returns.
The cost therefore depends on the size of that small set, not on the registry
(`MatchingPerformanceTest`).

## Service Requests

- `GET /beneficiaries/search` finds possible matches from partial details. It shows the
  reveal fields only.
- `POST /service-requests` asks the owner MDA for permission to serve someone. Ownership
  never transfers.
- The owner MDA decides at `/service-requests/{id}/accept` or `/decline`. A decline needs
  a reason.
- Accepting gives the requester read access and allows it to deliver. Both decisions are
  audited.

## Config endpoints

`GET /matching/config`, `PUT /matching/config` and `GET /matching/config/versions`.
Viewing needs `matching.view`. Publishing needs `matching.edit`.

Tests: `tests/Feature/Matching`, `tests/Unit/Matching`.
