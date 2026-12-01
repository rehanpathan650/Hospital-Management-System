# Deploying Wardline

This covers configuration, migrations, release and rollback, backups, monitoring, and the
verification evidence behind each point. Anything marked **verify in target hosting** was not
possible to check on the development machine.

## 1. Architecture at a glance

- **App:** Next.js 15 (`next build` → `next start`), Node 20+. Instances are **stateless**:
  sessions, sign-in throttling, idempotency keys and audit records all live in PostgreSQL, so any
  instance can serve any request. Run 2+ instances behind a load balancer.
- **Database:** PostgreSQL 14+ (16 tested). The database itself enforces the clinical and billing
  safeguards (partial unique indexes, CHECK constraints, triggers): see README › Safety guarantees.
- **No background job runner is required today.** Work that could move to one later: expired
  session / throttle cleanup (currently opportunistic on sign-in), and nightly backups (done by the
  database host).
- **No shared cache.** Every page that shows patient data is rendered per request with
  `Cache-Control: private, no-store`. Do **not** put a CDN or shared cache in front of
  authenticated routes. Only static assets (`/_next/static`, `/login/*` photos) are cacheable.

## 1a. Deploying on Vercel (no custom domain needed)

Hospitals are addressed by path (`/h/<hospital>`), so the free `your-project.vercel.app` address is
enough. A custom domain can be added later without code changes.

1. **Database:** create a managed PostgreSQL (Neon, Supabase, or Vercel Postgres/Neon). You need two
   connection strings:
   - `DATABASE_URL`: the **pooled** URL used by the app (Neon: the host with `-pooler`; Supabase:
     port 6543 with `?pgbouncer=true`). Add `&connection_limit=5&sslmode=require`.
   - `DATABASE_URL_UNPOOLED`: the **direct** URL, used only by migrations.
2. **Project settings → Environment Variables** (Production): `DATABASE_URL`, `DATABASE_URL_UNPOOLED`,
   `TRUST_PROXY=1` (Vercel sets `X-Forwarded-For`), `APP_VERSION`, and optionally
   `NEXT_PUBLIC_PRODUCT_NAME` and `NEXT_PUBLIC_SALES_EMAIL`. `NODE_ENV` is set by Vercel.
3. **Build:** Vercel runs `npm run vercel-build`, which applies pending migrations
   (`prisma migrate deploy`) and then builds. `postinstall` generates the Prisma client.
4. **First sign-in:** from your computer, with `DATABASE_URL`/`DATABASE_URL_UNPOOLED` pointing at the production
   database, run `npm run platform:owner -- you@yourcompany.test "Your Name"`. The temporary password is
   written to `secrets/` on your machine only. Sign in at `https://your-project.vercel.app/login`,
   choose your password, then add hospitals in `/platform`.
5. **Do not seed production.** `npm run db:seed` wipes the database and loads fictional data.

Serverless notes: the app keeps no state in memory or on disk between requests (sessions, throttling,
idempotency and audit are in PostgreSQL), and never writes files at runtime. The only in-memory item
is a 60-second token-to-hospital cache per instance, which never decides whether a session is valid.

## 2. Environment variables

See `.env.example` for the annotated template.

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | — | Pooled URL for the app. Add `?connection_limit=N&sslmode=require`. Keep `instances × N` below `max_connections` minus admin headroom. |
| `DATABASE_URL_UNPOOLED` | yes | — | Direct (unpooled) URL used by migrations. Locally the same as `DATABASE_URL`. |
| `NEXT_PUBLIC_PRODUCT_NAME` | no | `Wardline` | Name on the landing page, platform console and shared sign-in. |
| `NEXT_PUBLIC_SALES_EMAIL` | no | — | Shows "Book a demo" on the landing page. |
| `NODE_ENV` | yes | — | Must be `production`. Turns on the `__Host-` cookie prefix, `Secure` cookies and HSTS. |
| `SESSION_DAYS` | no | 1 | Absolute session lifetime. |
| `SESSION_IDLE_MINUTES` | no | 720 | Idle timeout; shift-length is typical. |
| `LOGIN_MAX_FAILURES` | no | 5 | Per account (per IP: 4×). |
| `LOGIN_WINDOW_MINUTES` / `LOGIN_LOCK_MINUTES` | no | 15 / 15 | Throttle window and lockout. |
| `TRUST_PROXY` | no | 0 | `1` only if your proxy overwrites `X-Forwarded-For`; otherwise per-IP limits can be spoofed. |
| `ALLOWED_ORIGINS` | no | — | Extra hosts allowed to post server actions (CSRF origin check) when behind a proxy that rewrites `Host`. |
| `APP_VERSION` | no | `dev` | Shown by `/api/health`. |

Secrets (`DATABASE_URL`) belong in the host's secret store, never in the image or repository.
`.env` is for local development only.

**HTTPS is required.** The session cookie is `__Host-hms_session` (`Secure`, `HttpOnly`,
`SameSite=Lax`, `Path=/`) and browsers drop it over plain HTTP. The browser also needs a secure
context for `crypto.randomUUID()`, which generates the payment, dispensing and transfer idempotency keys.

## 3. Migrations

Migrations live in `prisma/migrations` and apply in folder (timestamp) order:

| Order | Migration | What it adds |
| --- | --- | --- |
| 1 | `…_hospital_init` | Schema |
| 2 | `…_clinical_safeguards` | Partial unique indexes, CHECK constraints, immutability triggers |
| 3 | `…_note_unique_relation` | One note per encounter |
| 4 | `20261130120000_active_visit_only` | Patient-per-day uniqueness only for active visits |
| 5 | `20261201090000_security_integrity` | Session idle tracking, DB sign-in throttle, idempotency keys, audit outcome |
| 6 | `20261201120000_search_indexes` | `pg_trgm` + search/history indexes (needs `CREATE EXTENSION` privilege, or pre-create `pg_trgm`) |

Run them **once per release, before new instances take traffic**:

```powershell
npx prisma migrate deploy
```

All migrations so far are additive (new tables, columns, indexes), so the previous release keeps
working against the migrated schema. That makes rolling deploys safe.

> **Schema drift warning.** Some safeguards are raw SQL that Prisma's schema cannot express
> (`appointment_token_unique`, the trigram indexes, triggers, CHECKs). `prisma migrate diff` /
> `migrate dev` will propose dropping them. **Always delete those DROP lines** from generated
> migrations. Never use `prisma db push` against a real database.

On a large existing database, build the indexes from migration 6 with `CREATE INDEX CONCURRENTLY`
by hand first (same names). The migration's `CREATE INDEX` will then fail on name, so mark it
applied with `npx prisma migrate resolve --applied 20261201120000_search_indexes`.

## 4. Release procedure

1. `npm ci && npm run lint && npm run typecheck && npm test` (tests need a disposable database).
2. `npm run build`
3. Take a backup (§6) and note the restore point.
4. `npx prisma migrate deploy`
5. Roll instances one at a time. Each must pass `GET /api/health` (HTTP 200) before the next.
6. Smoke check: sign in as each role, open OPD queue, a chart, billing, ward board.

### Rollback

- **App only:** redeploy the previous build. Previous builds work with the current schema because migrations are additive.
- **Schema:** Prisma has no down-migrations. Prefer a forward fix. If a migration itself is bad and
  must be reverted, restore the pre-release backup (§6) into a new database, repoint
  `DATABASE_URL`, and accept the loss of writes since the backup. This is why step 3 is mandatory.

## 5. Health, logs, monitoring

- `GET /api/health` (public, no patient data): `200 {status:"ok", db:{latencyMs, activeConnections, maxConnections}, uptimeS, version}`, or `503` when the database is unreachable. Use it for load balancer readiness and uptime checks.
- **Structured logs:** one JSON line per event on stdout (`{"level","event","rid",…}`). Every request carries an `x-request-id` (an incoming valid id is kept, otherwise one is generated) that is echoed in the response header. Logs are redacted: no names, phones, notes, results, passwords or tokens. Errors log only name/code (`errorShape`), never messages that might contain data.
- **Audit log** (`/audit`, admin only): sign-in success/failure/throttle, logout, record access (notes, chart), denied attempts (`outcome="denied"`), payments, refunds, dispensing, admissions, transfers, discharges, note signing. Entries hold actor, action, record id, timestamp and outcome. They never contain clinical content.
- **Alert on:** health non-200; 5xx rate > 1%; p95 page latency > 2 s; `activeConnections / maxConnections` > 80%; spikes in `login_throttled` or `access_denied` events.
- Error-reporting tools (Sentry etc.) are **not** wired in. If you add one, disable request body, cookie and breadcrumb capture so it cannot collect patient data.

## 6. Backups and restore (tested)

Nightly logical backup, plus point-in-time recovery (WAL archiving) from the managed database
provider where available (**verify in target hosting**):

```powershell
pg_dump -Fc -d "$env:DATABASE_URL" -f hospital-$(Get-Date -Format yyyyMMdd-HHmm).dump
```

Restore into a **new** database, never over the live one:

```powershell
createdb hospital_restore
pg_restore --no-owner -d hospital_restore hospital-YYYYMMDD-HHMM.dump
```

**Restore test performed on 2026-12-01 (development machine):** dumped `hospital` (108 KB custom format), restored into `hospital_restore_test` and compared:

| | patients | appointments | payments | audit | migrations | triggers | indexes | CHECKs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| source | 46 | 38 | 20 | 141 | 6 | 2 | 79 | 8 |
| restored | 46 | 38 | 20 | 141 | 6 | 2 | 79 | 8 |

The `SIGNED_NOTE_IMMUTABLE` trigger still rejected an edit to a signed note on the restored copy.
Repeat this drill quarterly against a production-sized backup and record how long it takes.

**Release rehearsal performed on 2026-12-01** on a scratch database built at the previous release
(5 migrations, fictional seed):

| Step | Time | Check |
| --- | --- | --- |
| 1. Pre-release backup (`pg_dump -Fc`) | 0.8 s | |
| 2. `prisma migrate deploy` (adds `20261201120000_search_indexes`) | 9.2 s | 6 migrations, 4 trigram indexes, 22 patients unchanged |
| 3. App query against the migrated schema | — | search returns rows |
| 4. Rollback by restoring step 1 into a new database | 2.2 s | 5 migrations, 0 trigram indexes, 22 patients |

On the 200k-patient load database the same migration also applied cleanly. Build time on production
data is dominated by the GIN index builds: rehearse on a copy and use `CONCURRENTLY` (§3) if it's long.

Backups contain patient data: encrypt them at rest, restrict access, and set a retention period that meets local medical-records rules (**verify with the hospital**).

## 7. Capacity: what was measured

Measured on the development laptop (4 cores, shared with Chrome and Docker Desktop, 60–80% CPU busy
before the test). Database `hospital_load`: **200,046 fictional patients, 540,233 historical
visits, a 330-visit OPD day.**

**Query plans (EXPLAIN ANALYZE), before → after `20261201120000_search_indexes`:**

| Query | Before | After |
| --- | --- | --- |
| Name/MRN substring search, no match (worst case) | 562 ms seq filter | 0.8 ms trigram bitmap |
| Phone-digit search | 361 ms seq scan | 0.9 ms |
| Patient list, newest first | 56 ms parallel seq scan + sort | 0.2 ms index-only |
| Visit history for one patient | 52 ms seq scan | 0.2 ms |
| Duplicate check (DOB + name) | 41 ms seq scan | 0.2 ms |
| OPD queue for a day | 0.2 ms (already indexed) | 0.1 ms |

The patient-search total is capped at 1,000. Exact counts of broad terms took up to 1.1 s under load.

**HTTP load check** (`tests/load/load-check.ts`, production build, one instance, 20 concurrent users,
600 requests: 60% OPD queue, 15% patient search, 15% ward board, 10% display feed):

| Metric | Result |
| --- | --- |
| Error rate | **0%** (600 × HTTP 200), both runs |
| Throughput | 3.5 req/s (busy machine, 60–80% CPU) · **11.7 req/s** (rerun, 11% CPU before start) |
| Latency p50 / p95 / p99 | busy: 3.7 / 17.6 / 32 s · **rerun: 1.2 / 4.7 / 7.3 s** |
| p95 by screen (rerun) | display 0.5 s · wards 2.4 s · OPD 2.6 s · broad patient search 7.3 s |
| Single request, idle (OPD / patients / wards) | ~380 / ~100–270 / ~60–360 ms |
| Concurrent bed allocation (5 beds × 2 staff at once, during load) | **exactly 1 winner per bed**, loser gets "bed taken", 1 active assignment |
| 5 simultaneous submissions of one payment | **1 payment row** |
| Authorization over HTTP | lab/billing → notes API 403 · doctor → invoice API 403 · anonymous → 401 · lab → chart page 404 · doctor → notes 200 |

**Bottleneck:** server-side rendering CPU on a single Node process. Once indexed, SQL was not the
limit: no query exceeded ~300 ms even under contention. The OPD queue page is the heaviest render
(≈570 KB of HTML for a 330-visit day, after folding finished visits and capping long groups at
30 rows). A second instance on the same saturated laptop added no throughput. It did confirm that
one session works across instances (stateless). **The latency figures above are not a production
SLO.** Repeat the check on staging hardware:

```powershell
$env:BASE_URL="https://staging-hms.example.test"; $env:COOKIE_NAME="__Host-hms_session"
$env:DATABASE_URL="<staging database url>"; $env:REQUESTS="2000"; $env:CONCURRENCY="40"
npx tsx --require ./tests/preload.cjs tests/load/load-check.ts
```

It creates fictional patients and short-lived sessions (removed afterwards) and records one ₹1
payment on an open invoice. **Never run it against production.** Size instances so p95 < 1.5 s at
expected peak concurrency (a 300-bed hospital is roughly 40–80 concurrent staff).

## 8. Known risks and dependency advisories

`npm audit` (2026-12-01). The critical Next.js advisory was fixed by upgrading to 15.5.29. Remaining:

| Package | Severity | Exposure | Plan |
| --- | --- | --- | --- |
| `prisma` CLI → `@prisma/config` → `effect`, `deepmerge-ts` | high | Migration CLI only; not in the request path | Upgrade to Prisma 7 (breaking: config file, client generator) |
| `postcss` bundled in `next` | high | Build-time CSS processing of our own files; no user CSS | Upgrade to Next 16 (breaking) |
| `zod` 3 | high (memory exhaustion on oversized collections) | Server-side validation | Mitigated by 1 MB server-action body limit and bounded inputs; upgrade to zod 4 |

**Launch blockers (decide before go-live):**

1. **Record-level access.** Access is role-based: any doctor or nurse can open any chart. Every
   access is audited, but there is no care-team restriction or break-glass reason prompt. Confirm
   with the hospital's privacy officer whether that is acceptable.
2. **Staging load test** on target hardware with ≥2 instances (§7).
3. **TLS, proxy and HSTS** in the target hosting; set `TRUST_PROXY` correctly.
4. **Password reset** is administrator-assisted only (no email recovery). MFA is not implemented.
5. Backup encryption, retention, PITR and restore drill on production-sized data (§6).
6. Dependency upgrades in §8, or a documented risk acceptance.
