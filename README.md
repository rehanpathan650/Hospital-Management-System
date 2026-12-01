# Wardline: hospital operations for many hospitals

A multi-hospital (multi-tenant) platform. One platform owner opens hospitals; each hospital has its own
administrators, doctors and staff, its own patients, numbering, billing and audit trail, fully isolated
from every other hospital.

OPD registration → appointment or walk-in → consultation → lab / pharmacy → billing → follow-up, plus an inpatient workflow (admit, bed allocation, transfer, discharge, bed cleaning).

**Stack:** Next.js 15 (App Router, server actions) · TypeScript · PostgreSQL 16 · Prisma 6 · Tailwind CSS v4 · shadcn/ui-style components on Radix.
All demo data is fictional.

## Setup

Requirements: Node 20+ and Docker (or any PostgreSQL 14+).

```powershell
npm install
docker compose up -d db          # PostgreSQL on localhost:5433
copy .env.example .env           # DATABASE_URL=postgresql://hotel:hotel@localhost:5433/hospital
npx prisma migrate deploy        # schema + DB safeguards (constraints, triggers)
npm run db:seed                  # fictional demo: a platform owner and two hospitals
npm run dev                      # http://localhost:3000
```

### Addresses (no custom domain needed)

| Address | Who | What |
| --- | --- | --- |
| `/` | visitors | Product landing page (signed-in staff see their dashboard here) |
| `/login` | everyone | Shared sign-in; each account opens its own hospital |
| `/h/<hospital>` | a hospital's staff | That hospital's own branded sign-in page, e.g. `/h/sahyadri` |
| `/h/<hospital>/display` | waiting room TV | Public token board for that hospital (tokens and rooms only) |
| `/platform` | platform owner | Open, suspend and reactivate hospitals; reset their administrators' passwords |

On Vercel these work on the free `*.vercel.app` address as-is.

### Hospital isolation

- Every row of hospital data carries its hospital. A query extension in `src/lib/db.ts` adds the
  acting hospital to every read, update and delete, and stamps it on every new row (including nested
  creates). The acting hospital comes from the signed-in user's session, or from `tenant.run(...)` in
  scripts and public per-hospital pages (`src/lib/tenant.ts`).
- **Fail-closed:** with no hospital known, a query throws instead of touching all hospitals.
- **In the database too:** `hospitalId` defaults to the connection setting `app.hospital_id`, which the
  app never sets, so a row written without a hospital is rejected by PostgreSQL itself.
- MRNs, invoice and receipt numbers, bed labels and codes are unique **per hospital**.
- `tests/isolation.test.ts` tries cross-hospital reads, updates, deletes, mislabelled writes and raw
  searches, and checks that suspending a hospital blocks its sign-ins.

### Roles

- **Platform owner** (`SUPER_ADMIN`): one per platform. Creates hospitals and their first
  administrator. Sees counts only, never patient records.
- **Hospital administrator:** adds the hospital's doctors and staff in Settings. Adding a doctor also
  creates their doctor profile (department, room, fee) and a default timetable.
- **Doctors and staff:** every person has their own login. Email is unique across the platform, so a
  doctor who works at two hospitals has two accounts (one email each).

`npm test` runs the end-to-end workflow scenarios plus the security/concurrency suite (role matrix, sign-in throttling, idempotent payments/dispensing/transfers, double check-in) against the database (it adds fictional patients each run). `npm run lint` and `npm run typecheck` must pass before release.

**Deploying:** see [DEPLOYMENT.md](DEPLOYMENT.md): environment variables, migration order, release/rollback, tested backup & restore, health/logging, measured capacity and launch blockers. Staging load check: `tests/load/load-check.ts`.

### Accounts and passwords

There are no shared or default passwords. Seeding (`npm run db:seed`) gives every account, including the platform owner, its own random 20-character temporary password and writes them to `secrets/staff-credentials.local.txt` (other databases get `secrets/staff-credentials.<database>.local.txt`). The `secrets/` folder is git-ignored. Each person must choose their own password (12+ characters) at first sign-in.

Accounts created in the app (a hospital by the platform owner, staff by a hospital administrator) get a temporary password that is shown once on screen, for handing over in person.

To create the platform owner on a real database (for example right after deploying):

```powershell
npm run platform:owner -- you@yourcompany.test "Your Name"
```


To issue fresh temporary passwords on an existing database (for example after a handover, or if the file is lost):

```powershell
npm run accounts:reset
```

Add email addresses after `--` to reset only those accounts. Hand passwords over privately, then delete the file.

The waiting-room display for each hospital is public at `/h/<hospital>/display` and shows tokens only.

## Screens

| Route | What it is |
| --- | --- |
| `/` | Role-specific home: actionable items (patients waiting, unsigned notes, results awaiting verification, beds pending cleaning, unpaid invoices) |
| `/opd` | **Live OPD queue** by department → doctor. Token, appointment time, arrival, live waiting time, next action. Book / walk-in / reschedule / cancel / no-show in drawers; filters and drawer state live in the URL, scroll is preserved; auto-refreshes every 20 s and flashes changed rows |
| `/patients/[id]` | **Patient chart** for doctors and nurses: sticky identity + allergies + current encounter; vitals, draft→signed notes with audited amendments, prescriptions, lab orders/results (verified only), history with a side-by-side previous-visit reviewer. Reception/billing get an administrative record with no clinical content |
| `/wards` | **Ward board** grouped by ward and room; Available / Reserved / Occupied / Cleaning / Out of service (colour + icon + label); admit, transfer, discharge, mark cleaned; pending handoffs; list view on small screens; patient detail by role |
| `/billing`, `/billing/[id]` | **Billing desk**: itemised consultation / lab / pharmacy / bed / procedure charges, discounts, partial payments, refunds, receipts, printable invoice (`/print/invoice/[id]`, `/print/receipt/[id]`) |
| `/lab` | Ordered → Sample collected → Processing → Verified; verification publishes to the chart |
| `/pharmacy` | Dispense authorised prescriptions (first-expiring in-date batch first); stock, batches, expiry, receiving |
| `/appointments` | Day schedule grid (doctors × slots) |
| `/audit`, `/settings` | Admin: audit trail (changes, record access, denied attempts); facility details and staff accounts |

## Design system & motion

- **Look:** deep ink navigation (`navy-*` tokens, now neutral ink), warm white surfaces (`paper-*`), restrained teal accent, Inter with tabular numerals (`.tnum`) for tokens, waiting times, bed numbers and amounts. Every status chip pairs colour with an icon and a text label (`src/components/status.tsx`).
- **Drawer** (`src/components/ui/drawer.tsx`): right-side panel on desktop with the queue/board still visible and usable; full-height detail view with a back control on phones. Escape closes it, and focus returns to the row that opened it immediately on close.
- **Motion** (Framer Motion, `src/components/motion.tsx`) — one animation owner per element:
  - drawer + backdrop: 200 ms
  - chart subsection tabs and previous-visit switching: 140 ms fade-in (content swaps instantly; patient identity stays fixed)
  - server-confirmed feedback badges: OPD check-in / call-in, bed transfer ("Moved here" / "Sent to cleaning"), bed cleaned, billing payment banner and balance
  - reduced-motion: `MotionConfig reducedMotion="user"` plus zero-duration presets, so nothing moves and state changes are immediate
- **Stable live queue:** auto-refresh every 20 s, but updates that arrive while staff are reading/interacting (pointer, keys or scroll in the last 6 s) are held behind an "N updates · Show" control and applied once the list is idle (never held more than 30 s). The user's own confirmed actions and "Refresh now" apply at once.
- No GSAP: there is no public marketing homepage. The only public page is the token-only waiting-room display.
- Before/after captures: `docs/screenshots/` (`before-*` / `after-*`, OPD queue and drawer, desktop and mobile).

## Safety guarantees (enforced in PostgreSQL)

- One active booking per doctor slot; tokens unique per doctor-day; one active visit per patient/doctor/day (partial unique indexes).
- A bed holds at most one active assignment; an admission at most one bed; a patient at most one active admission.
- Drug batch stock `CHECK (quantity >= 0)`; one dispensation per prescription; automatic charges keyed by source so nothing bills twice.
- Signed notes can change only through an amendment (trigger); verified lab results are immutable (trigger).
- A medicine can be prescribed once per visit (row-locked check), so a double-submitted prescription can't create a duplicate order.
- Money is integer paise; INR and Asia/Kolkata by default (configurable).

## Access control

Capabilities are defined in `src/lib/permissions.ts` and enforced on the server for every page, server action, API route and print view. Clinical notes (`/api/patients/:id/notes`, chart note sections) are limited to doctors and nurses. Chart views, record views, notes API reads, invoice views and denied attempts are written to the audit log.

## Project notes

- `_archive/hotel-prototype/` holds an unrelated hotel prototype started earlier in this folder. It's excluded from the build and can be deleted.
- `prisma/migrations/*_clinical_safeguards` holds the hand-written constraints and triggers.
