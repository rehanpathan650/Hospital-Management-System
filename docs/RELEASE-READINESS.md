# Release readiness — Sahyadri HMS (2026-12-01)

**Assessment: not ready for production go-live. Ready for a staging deployment and a pilot with
fictional or consented test data.** The application-level controls below are implemented and checked.
The open items are policy decisions, hosting configuration and a load test on real hardware, none of
which can be completed from the development machine.

Evidence sources: `npm test` (9 PostgreSQL-backed tests), `tests/load/load-check.ts` (HTTP load,
concurrency and access checks against a production build), browser checks (`docs/ROUTE-COVERAGE.md`),
the release rehearsal and restore test (`DEPLOYMENT.md` §6), and EXPLAIN measurements (§7).

## OWASP ASVS 4.0.3 — Level 2 checklist (application-relevant chapters)

| ASVS area | Control in this app | Evidence | Status |
| --- | --- | --- | --- |
| V2.2 Brute force | DB-backed throttle per account (5) and per IP (20) / 15 min; shared by all instances | test "throttle locks after 5 concurrent failures" | ✔ |
| V2.2 / V3 Account enumeration | Same message and bcrypt work for unknown and wrong-password logins | timing test | ✔ |
| V2.1 Password storage | bcrypt (cost 10) | code review | ✔ |
| V2.5 Recovery | Admin-assisted reset only; no self-service recovery or MFA | — | ✖ **blocker 4** |
| V3.2–3.3 Session lifetime | Opaque 256-bit token, SHA-256 hashed at rest; idle 12 h and absolute 1 day (configurable); expired sessions rejected | code + config | ✔ |
| V3.3 Revocation | Logout deletes the session; password change and deactivation revoke all sessions | browser (logout) + code | ✔ |
| V3.4 Cookie attributes | `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` in production | browser (cookie not readable from JS) | ✔ |
| V4.1–4.2 Access control | Every page, server action and API calls `requirePage` / `requireCap`; writes check the treating doctor | role matrix + record-level tests; load-check 401/403 | ✔ |
| V4.2 Record-level reads | Any doctor or nurse can read any chart (audited) | — | ⚠ **blocker 1** (policy) |
| V4.3 Admin interfaces | `/audit`, `/settings` admin-only | role matrix | ✔ |
| V5 Validation | zod schemas on every action; length caps; 1 MB action body limit; parameterised Prisma / tagged SQL only | code review | ✔ |
| V5 / V13 CSRF | Next server actions check Origin; `SameSite=Lax`; `ALLOWED_ORIGINS` for proxies | config | ✔ (verify behind target proxy) |
| V7 Logging | JSON logs with request id; regex redaction; errors log name/code only | code review | ✔ |
| V7.1 Audit trail | Actor, action, target id, timestamp, outcome on logins, denials, chart/notes/invoice views, prints, patient searches (count only), and all clinical, billing and bed writes; no clinical values | test "audit entries carry outcome and no clinical values"; DB check | ✔ |
| V8.1–8.2 Data protection | `Cache-Control: private, no-store` on authenticated pages and APIs; no browser storage of patient data (only the reduce-motion preference) | browser storage check | ✔ |
| V8.3 Backups | `pg_dump` restore tested; release rehearsal with rollback | DEPLOYMENT §6 | ✔ (encryption and PITR: **blocker 5**) |
| V9 Transport | HSTS sent in production; TLS is the host's job | — | ⚠ **blocker 3** |
| V10 / V14.2 Dependencies | Critical Next.js advisory fixed; 6 high-severity advisories remain, all needing major upgrades | `npm audit` | ⚠ **blocker 6** |
| V11 Business logic | DB constraints + row locks + idempotency keys: one booking per slot, one active bed assignment, no negative stock, one payment per key | concurrency tests + load-check races | ✔ |
| V12 Files | No uploads or attachments exist in the app | route inventory | n/a |
| V14.4 Headers | `X-Frame-Options DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP | `next.config.ts` | ✔ (no CSP yet: recommended) |

**Cross-facility isolation:** the data model has a single facility (`FacilitySettings` id 1), so there
is no tenant boundary to test. A multi-facility rollout would need a facility key on records and on
every query. That is a design change, not a configuration.

**Not audited by design:** patient typeahead lookups in booking/registration (every keystroke would
flood the log). The patient-search page, opening a record or chart, and every write are audited.
Revisit if the privacy officer wants lookup-level auditing.

## Integrity under concurrency and retries (verified)

| Scenario | Result |
| --- | --- |
| Two staff assign the same bed at the same moment (5 beds, during load) | 1 success + 1 "bed taken" each time; 1 active assignment |
| Same payment submitted 3× concurrently and 5× during load | 1 payment row |
| Dispense retried with the same key | stock reduced once |
| Transfer retried with the same key | 1 transfer |
| Same visit checked in from two desks | 1 encounter, consultation billed once |
| Another doctor tries to start, document or prescribe | rejected |

## Capacity (measured, development machine — not staging)

Assumed peak for a ~300-bed hospital: 40–80 concurrent staff, ~1,000 OPD visits/day, 200k+ patients.

- Searches and history queries take under 7 ms on 200k patients and 540k visits after the index migration (EXPLAIN-verified).
- One production instance on a 4-core laptop, 20 concurrent users: **11.7 req/s, p95 4.7 s, 0% errors**.
- **First bottleneck:** server-side rendering CPU in the single Node process (OPD queue page; broad patient searches matching ~10% of records). Not the database.
- Sessions and rate limits work across instances (one cookie accepted by two instances).
- Background jobs: none needed yet. No exports or notifications exist. Session and throttle cleanup run inline.

## Unresolved launch blockers

1. **Privacy policy — record-level read access.** Decide whether chart reads stay open to all
   clinicians (audited) or move to care-team access with a break-glass reason. Owner: privacy officer.
2. **Staging load test** on target hardware with ≥2 instances behind the load balancer, at expected
   peak (40–80 users). Accept only if p95 < 1.5 s for OPD and search.
3. **Hosting:** TLS termination, HSTS, `TRUST_PROXY`, `ALLOWED_ORIGINS`, secret store, DB role
   without superuser, `pg_trgm` availability, alerting on health, 5xx, latency and connections (DEPLOYMENT §5).
4. **Account recovery and MFA:** decide whether admin-assisted reset is acceptable, or integrate hospital SSO / MFA.
5. **Backups:** encryption at rest, retention per medical-records law, PITR, quarterly restore drill on
   production-sized data.
6. **Dependencies:** upgrade Prisma 7, Next 16, zod 4 (or record a risk acceptance).
7. **Content Security Policy:** not yet set; add and test before go-live.
8. **Login photograph:** the login uses an original SVG illustration. A licensed corridor photograph
   (optimised WebP/AVIF) needs to be sourced if a photo is required.
