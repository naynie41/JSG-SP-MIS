# JIG-SPOTS

Jigawa Social Protection Operations and Tracking System. One platform where the
State's ministries, departments and agencies (MDAs) and partner organisations
register social protection beneficiaries, record the benefits they deliver, and
report on coverage, without registering the same person twice.

- **Backend:** Laravel 12 (PHP 8.3), REST API only, in [api/](api/)
- **Frontend:** React + TypeScript (Vite), in [web/](web/)
- **Data:** PostgreSQL 16 + PostGIS · **Cache/sessions:** Redis · **Queue:** RabbitMQ
- **Runs in:** Docker Compose

## What it does

- **Registry.** Beneficiaries and households enter only by bulk upload (Excel/CSV,
  Kobo, ODK, SOCU) or the REST intake, always bound to an activity. Each row is
  validated and checked for duplicates before anything is saved.
- **Ownership.** The first MDA to register a person owns the record. Another MDA that
  finds the same person asks the owner for permission to serve them.
- **Programmes and benefits.** A central programme catalog, MDA-owned activities under
  it, and a benefit ledger. The system records deliveries; it never moves money.
- **Referrals and grievances,** with deadlines and in-app notifications.
- **Reporting.** Dashboards, a map, scheduled reports and CSV/Excel/PDF exports. These
  contain aggregate figures only, with no personal data.
- **Consoles per role:** System Administrator, MDA, SP Coordination, M&E Officer,
  Executive and Development Partner.
- **Public resource library** at `/resources`. This is the only page that works
  without signing in.

## Run it locally

You need Docker with the Compose plugin, about 4 GB of free RAM, and ports `8080`,
`5173`, `5432`, `6379`, `5672` and `15672` free.

```bash
git clone https://github.com/naynie41/JSG-SP-MIS.git
cd JSG-SP-MIS
docker compose up -d --build
```

On first boot the containers create `api/.env` and `web/.env` from their
`.env.example` files, install dependencies, generate `APP_KEY` and run the
migrations. The first start takes a few minutes. You can follow it with
`docker compose logs -f api web`. Then load the roles, the first admin and the sample
data:

```bash
docker compose exec -u www-data api php artisan db:seed
```

Check that the API is up:

```bash
curl http://localhost:8080/api/v1/health   # 200, database connected, PostGIS enabled
```

| Service     | Address                      |
| ----------- | ---------------------------- |
| Web app     | http://localhost:5173        |
| API         | http://localhost:8080/api/v1 |
| PostgreSQL  | `localhost:5432`             |
| Redis       | `localhost:6379`             |
| RabbitMQ UI | http://localhost:15672       |

Everyday commands:

```bash
docker compose ps             # status
docker compose logs -f api    # logs for one service
docker compose down           # stop and keep data
docker compose down -v        # stop and delete all data
docker compose restart worker # restart the worker after changing job code
```

## First sign-in

Open http://localhost:5173 and sign in with `SEED_ADMIN_EMAIL` and
`SEED_ADMIN_PASSWORD` from `api/.env`. The System Administrator must set up
two-factor authentication on first sign-in. To do that, add the setup key to an
authenticator app and keep the recovery codes.

Users you create sign in once with the shared default password
(`DEFAULT_USER_PASSWORD`) and must then choose their own.

`db:seed` creates the six roles, two sample MDAs, sample staff and synthetic
records, so every screen has data. They never run in production. Seeders for more
demo data are in `api/database/seeders`. You can run any of them with
`docker compose exec api php artisan db:seed --class=<Name>`. For example,
`LocalDevSeeder` adds test accounts that don't need two-factor sign-in.

## Tests and checks

```bash
# Backend: Pint, PHPStan and the test suite
docker compose exec -u www-data api composer check

# Frontend
docker compose exec web npm run test   # Vitest
docker compose exec web npm run lint   # oxlint
docker compose exec web npx tsc -b     # type check
docker compose exec web npm run build  # production build
```

CI runs the same checks on pull requests and pushes to `main`.

## Configuration

Settings live in environment files. Only the `.env.example` templates are committed.

- **API:** [api/.env.example](api/.env.example). Database, Redis, RabbitMQ, CORS, mail
  and app settings.
- **Web:** [web/.env.example](web/.env.example). `VITE_API_BASE_URL` and the app name.

To change ports or dev credentials, create a root `.env` file, which Compose reads
automatically:

```dotenv
API_HTTP_PORT=8081
WEB_PORT=3000
POSTGRES_PASSWORD=use-a-strong-password
RABBITMQ_PASSWORD=use-a-strong-password
```

If you change a database or RabbitMQ password here, update the same value in
`api/.env`.

## Deployment

Production runs on the same Docker images, using `docker-compose.prod.yml`. See
[docs/DEPLOY.md](docs/DEPLOY.md) for releases, rollback and backups. If a release
adds a permission, run `RolesAndPermissionsSeeder` as part of it.

## Troubleshooting

- **A service isn't healthy.** The first boot is still installing dependencies. Check
  `docker compose logs -f <service>`.
- **The health check returns 503.** The API can't reach PostgreSQL. Check that
  `DB_PASSWORD` in `api/.env` matches `POSTGRES_PASSWORD`.
- **A port is already in use.** Override it in the root `.env`.
- **To start from scratch,** run `docker compose down -v && docker compose up -d --build`.

## Further reading

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): system design and data model
- [docs/DECISIONS.md](docs/DECISIONS.md): design decisions that are settled
- [docs/CONVENTIONS.md](docs/CONVENTIONS.md): coding and API conventions
- [docs/SECURITY.md](docs/SECURITY.md): security and data protection
- [api/README.md](api/README.md) and [web/README.md](web/README.md): working on each part
