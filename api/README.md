# JIG-SPOTS API

The Laravel 12 (PHP 8.3) REST API. It is the only part that writes to the database,
and it enforces sign-in, two-factor authentication, permissions, MDA scoping and the
audit log. The web app in [../web](../web) only calls it.

To set it up and run it, follow the [root README](../README.md). Run all commands
inside the containers.

## Layout

| Path | What it holds |
| --- | --- |
| `app/Domain/<Area>/` | One folder per business area (Access, Registry, Matching, Programme, Benefit, Referral, Grievance, Reporting, Sync and others), with its models, services, policies and routes |
| `app/Http/` | Controllers, request validation and response shapes |
| `app/Console/Commands/` | Operator commands for admin accounts, backups, the audit-chain check, data retention and permission sync |
| `routes/api.php` | Every endpoint under `/api/v1`, each with the permission it needs |
| `database/` | Migrations and seeders. The sample-data seeders don't run in production |
| `tests/` | The PHPUnit suite. It runs on an in-memory SQLite database |

Most domain folders have a `README.md` that explains their rules. Start with
[Access](app/Domain/Access/README.md), [Registry](app/Domain/Registry/README.md) and
[Matching](app/Domain/Matching/README.md).

## Checks

```bash
docker compose exec -u www-data api composer check   # Pint, PHPStan and the tests
```

CI runs these checks and `composer audit` on pull requests and pushes to `main`.

## Before you change anything

- [../docs/DECISIONS.md](../docs/DECISIONS.md): the design decisions that are settled. Code
  comments cite them as "Decisions §N".
- [../docs/SECURITY.md](../docs/SECURITY.md): security and data protection
- [../docs/CONVENTIONS.md](../docs/CONVENTIONS.md): API shape, naming, errors and tests
- [../docs/DEPLOY.md](../docs/DEPLOY.md): releases. If a release adds a permission, it must
  run `RolesAndPermissionsSeeder`.
