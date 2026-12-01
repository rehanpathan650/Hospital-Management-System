# Route coverage — redesign round 3 (2026-12-01)

Legend: **✔ browser** = checked in the browser this round · **✔ test** = covered by automated tests or the
load check · **prior** = verified in an earlier round and unchanged since · **—** = not applicable.
All checks used fictional data (`hospital_demo`, `hospital_load`).

| Route | Who can open it | What changed in this redesign | Desktop | Mobile | Access check |
| --- | --- | --- | --- | --- | --- |
| `/login` | public | Asymmetric layout, GSAP image + wordmark, failed / network / locked states, password toggle, recovery disclosure | ✔ browser | prior | throttle + generic error ✔ test |
| `/` Home | all roles | Role-specific "Needs your attention"; doctor tiles now open the draft note / new result directly | ✔ browser (admin, doctor) | prior | `?denied=1` notice ✔ browser |
| `/opd` OPD queue | admin, reception, doctor, nurse | State-grouped worklist, summary strip, doctor column, headers, folded finished groups, focus kept through check-in, drawer restores filters, scroll and focus | ✔ browser | ✔ browser | lab → redirected ✔ browser |
| `/appointments` Schedule | admin, reception, doctor | Shared shell and grouped nav | prior | prior | ✔ test (role matrix) |
| `/patients` Search | admin, reception, doctor, nurse, billing (lab and pharmacy see name + MRN only) | Server pagination, count capped at 1,000, demographics hidden per role | prior | prior | ✔ test |
| `/patients/new` | admin, reception | **Search first**: matches offer Walk-in / Book / Record; form opens on request, prefilled from the typed name | ✔ browser | — | ✔ test (role matrix) |
| `/patients/[id]` Chart | doctor, nurse (full); others see the demographic record | Sections stay mounted (drafts kept); **unsaved-changes guard** on vitals, prescriptions, lab orders and note edits; keyed per patient | ✔ browser | prior | lab → 404 ✔ browser + ✔ test; other doctor can't write ✔ test |
| `/wards` Ward board | admin, doctor, nurse, reception | **Transfer shows From → To** (ward and room); both beds highlighted after a confirmed transfer; non-available beds disabled | ✔ browser | prior | bed race ✔ test |
| `/lab` | admin, lab | **"Next: … by lab staff"** shown when the viewer can't act | ✔ browser | prior | ✔ test |
| `/pharmacy` | admin, pharmacist | **"Next: dispensing by a pharmacist"** when the viewer can't act; idempotent dispensing | ✔ browser | prior | ✔ test |
| `/billing` Desk | admin, billing, reception | Shared shell | prior | prior | doctor → 403 on invoice API ✔ test |
| `/billing/[id]` Invoice | admin, billing, reception | Sticky payment summary; "Payment confirmed" next to the balance; idempotent pay / refund | ✔ browser (before / after) | prior | ✔ test |
| `/audit` | admin | Shared shell; denied attempts carry `outcome` | prior | — | ✔ test |
| `/settings` | admin | Shared shell; deactivation and password change revoke sessions | prior | — | ✔ test |
| `/print/invoice/[id]`, `/print/receipt/[id]` | billing roles | Unchanged print layouts; `no-store` | prior | — | `billing.view` |
| `/display` | public (tokens only) | Unchanged | prior | — | no patient names |
| Not found (`app/not-found`, `(app)/not-found`) | — | **New**: branded page; inside the app shell for staff routes; same page for "not allowed" (no existence leak) | ✔ browser | — | — |
| Screen error (`(app)/error`) | — | **New**: retry and home, digest reference only, no error text | built | — | — |
| Loading (`(app)/loading`) | — | **New**: skeleton in the shell | built | — | — |
| `/api/health`, `/api/display`, `/api/invoices/[id]`, `/api/patients/[id]/notes` | as noted | Health check; 401 / 403 JSON | — | — | ✔ test (load-check authz) |

## Journeys walked this round

- Login fails then succeeds (keyboard only) → OPD → drawer → check-in → close: filters, scroll and focus restored. Inline check-in keeps focus as the row moves groups.
- Registration: search "Kulk" → existing match → Book opens the booking drawer with the patient preselected.
- Chart: enter vitals → leave → prompt; stay keeps the value; switching sections doesn't prompt; after saving, leaving doesn't prompt.
- Wards: occupied bed → Transfer → From/To panel (cancelled without saving).
- Access: lab technician blocked from OPD (page), notes and invoice APIs (403), and the chart (404).
- Reduced motion on (persisted) → drawer opens without animation. Sign-out → protected pages return to login.

End-to-end OPD (register → book → walk-in → check in → vitals → sign → lab → verify → dispense → pay) and
inpatient (admit → conflicting allocation → transfer → discharge → clean) flows run in `npm test` against PostgreSQL.

## Known gaps

- Back/forward browser buttons inside the app are not intercepted by the unsaved-changes guard (closing or reloading the tab and in-app links are).
- The login visual is an original inline SVG illustration (`src/app/login/corridor.tsx`: sunlit corridor with wayfinding signs), not a licensed photograph.
- TanStack Table was not added: worklists are grouped lists and nothing needed column sorting or virtualisation yet.
