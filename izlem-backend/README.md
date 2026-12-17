# İzlem Backend

NestJS 10 API for İzlem, a school behaviour-tracking platform. Postgres via
Prisma, Redis (Bull) for the notification queue, Socket.IO for live updates.
See the [root README](../README.md) for what the product does.

## Run locally

```bash
# Postgres and Redis (any recent versions work)
docker run -d --name izlem-postgres -e POSTGRES_USER=izlem -e POSTGRES_PASSWORD=izlem -e POSTGRES_DB=izlem -p 5433:5432 postgres:16-alpine
docker run -d --name izlem-redis -p 6380:6379 redis:7-alpine

cp .env.example .env
npm install
npx prisma generate
npx prisma migrate deploy   # create the tables
npx prisma db seed          # demo data: 2 schools, all roles, password "password123"
npm run start:dev           # http://localhost:3000/api
```

`npx prisma db seed` wipes and recreates all data. Seeded logins include
`admin@izlem.com`, `teacher@izlem.com`, `guide@izlem.com` and `parent@izlem.com`.

## Tests

```bash
npm test
```

Unit tests cover tenant scoping, the rule engine, parent registration and the
error filter.

## Database migrations

Schema changes go through Prisma Migrate:

```bash
npx prisma migrate dev --name <change>   # creates prisma/migrations/<timestamp>_<change>
npx prisma migrate deploy                # applies pending migrations (CI / hosting)
```

`prisma/migrations/0_init` is a baseline of the schema as it was when the
project used `prisma db push`. A database that was created with `db push`
already has these tables, so mark the baseline as applied once instead of
running it:

```bash
npx prisma migrate resolve --applied 0_init
```

## Code map

| Folder | What it does |
| --- | --- |
| `src/auth` | Register (pending admin approval), login, JWT strategy, role guard |
| `src/incident` | Incident logging, 15-minute hallway monitor, rule engine, notifications queue, `/incidents` socket |
| `src/student` | Student directory, profiles, flagged students, resolving triggered actions |
| `src/configuration` | Per-school categories and escalation rules |
| `src/admin` | User approval, semesters, dashboard analytics |
| `src/parent` | Parent portal (linked students only) |
| `src/chat` | Teacher–parent chat over `/chat` socket |
| `src/common` | Tenant-scoped Prisma client, response envelope, error filter |

### Multi-school data separation

Every request carries the user's `schoolId` from the JWT. Services either
filter by it explicitly or use `prisma.forTenant(schoolId)`, which adds the
school to every query and create on school-owned models
(`src/common/prisma/prisma.extension.ts`). Prefer `forTenant` in new code.

### Escalation rules

After each incident, `RuleEngineService` counts the student's live incidents
in that category during the current semester. Every active rule whose
threshold has been reached fires once per student per semester, creating a
`TriggeredAction` and running its action (warning, parent email, guide flag,
detention, praise email).
