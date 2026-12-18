# Audit

An append-only log of security events and data changes. Nothing in it can be edited or
deleted, and tampering can be detected.

## What an entry holds

Each `audit_log` row records:
- the actor and their MDA;
- the action, such as `user.created` or `auth.login`;
- the entity type and id;
- before and after snapshots;
- the IP address and user agent;
- a per-request `correlation_id`.

Rows have only `created_at`, because they are never updated.

## How it works

| Piece | What it does |
| --- | --- |
| `Models/AuditLog` | The append-only model. It refuses updates and deletes |
| `Services/AuditLogger` | The single `record(...)` entry point. It adds the actor and request details |
| `Concerns/Auditable` | A trait on a model that logs create, update and delete with scrubbed before/after values |
| `Support/AuditScrubber` | Redacts secrets and masks personal data (configured in `config/audit.php`) |
| `Listeners/AuditEventSubscriber` | Turns Access events (lockout, MFA, cross-MDA grants) into entries |

Events that write no model, such as sign-in, sign-out and failed sign-in, call
`AuditLogger` directly.

## Tamper protection

- **Database triggers.** On PostgreSQL, triggers reject `UPDATE`, `DELETE` and `TRUNCATE`
  on `audit_log` for every database user, including the app's own.
- **Model guard.** The model refuses the same operations. This is what protects the
  SQLite test database.
- **Hash chain.** Each entry stores the previous entry's hash and a SHA-256 hash of
  itself, so an edit, deletion or reordering breaks every later hash. Check the chain
  with `php artisan audit:verify-chain`.

## Secrets and personal data

- Secrets (passwords, MFA secrets, recovery codes, tokens) are stored as `[redacted]`.
- Personal data (email, phone, NIN, BVN, address, a user's name) is masked, for example
  `jo***`.
- IDs and the names of MDAs and roles stay readable.

## Making a model auditable

Add `use App\Domain\Audit\Concerns\Auditable;`. Then override:
- `auditExcluded()` for noisy operational columns;
- `auditMask()` and `auditOmit()` for fields that hold personal data or secrets.

Never make `AuditLog` itself auditable.

Tests: `tests/Feature/Audit`.
