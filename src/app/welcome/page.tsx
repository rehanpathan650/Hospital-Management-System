import Link from "next/link";
import {
  ArrowRight, BedDouble, Building2, CalendarClock, FlaskConical, KeyRound, Lock, Pill, ReceiptIndianRupee,
  ScrollText, ShieldCheck, Smartphone, Stethoscope, UserPlus,
} from "lucide-react";
import { PRODUCT } from "@/lib/hospitals";
import { CtaBand, SALES, SiteFooter, SiteHeader } from "@/components/site/chrome";
import { RoleTour } from "@/components/site/role-tour";

export const metadata = {
  title: { absolute: `${PRODUCT}: the operating system for community hospitals` },
  description: "OPD queues, patient charts, wards, lab, pharmacy and billing in one calm, secure app. Each hospital runs fully on its own.",
};


/** Public landing page. Shown at / to visitors who are not signed in. All sample data is fictional. */
export default function Welcome() {
  return (
    <div className="min-h-dvh bg-paper-50 text-ink-900">
      {/* ───────────── Hero */}
      <header className="relative overflow-hidden bg-navy-950 text-white">
        <div aria-hidden className="animate-glow pointer-events-none absolute left-1/3 top-[-280px] size-[900px] rounded-full bg-teal-500/25 blur-[120px]" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />

        <SiteHeader dark />

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-10 sm:px-8 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:pb-28">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[13px] font-semibold text-teal-100 ring-1 ring-white/15">
              <span className="animate-pulse-dot size-2 rounded-full bg-teal-500" aria-hidden />Built for community hospitals
            </p>
            <h1 className="animate-rise mt-5 font-display text-[46px] leading-[0.98] tracking-tight sm:text-[64px] lg:text-[76px]">
              Your whole hospital, <span className="text-teal-100">one calm screen.</span>
            </h1>
            <p className="mt-5 max-w-lg text-[17px] leading-relaxed text-white/72">
              Registration, OPD tokens, charts, wards, lab, pharmacy and GST billing. Every role sees only its work, and every hospital runs fully on its own.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {SALES ? (
                <a href={`mailto:${SALES}?subject=${encodeURIComponent(`${PRODUCT} demo`)}`} className="inline-flex h-12 items-center gap-2 rounded-lg bg-teal-500 px-5 text-[15px] font-bold text-navy-950 shadow-[0_10px_30px_-10px_rgba(51,152,138,0.8)] hover:bg-teal-100">
                  Book a demo<ArrowRight className="size-4" aria-hidden />
                </a>
              ) : null}
              <Link href="/login" className={SALES
                ? "inline-flex h-12 items-center gap-2 rounded-lg px-5 text-[15px] font-semibold text-white ring-1 ring-white/25 hover:bg-white/10"
                : "inline-flex h-12 items-center gap-2 rounded-lg bg-teal-500 px-5 text-[15px] font-bold text-navy-950 hover:bg-teal-100"}>
                Staff sign in<ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <p className="mt-5 text-[13px] text-white/50">Works in any modern browser, on desktops at the front desk and phones at the bedside.</p>
          </div>
          <ProductPreview />
        </div>
      </header>

      {/* ───────────── Proof strip */}
      <section aria-label="Highlights" className="border-b border-line bg-paper-50">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-y-6 px-4 py-8 sm:px-8 lg:grid-cols-4">
          {[
            ["1 login", "for every doctor and staff member"],
            ["7 roles", "each seeing only its own work"],
            ["0 shared records", "between hospitals"],
            ["Every change", "recorded in the audit trail"],
          ].map(([k, v]) => (
            <div key={k} className="px-2">
              <dt className="font-display text-[30px] leading-none text-ink-900">{k}</dt>
              <dd className="mt-1.5 text-sm text-ink-500">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ───────────── Modules strip */}
      <section aria-label="Modules" className="overflow-hidden border-b border-line bg-paper-100 py-4">
        <div className="animate-marquee flex w-max gap-3">
          {[...MODULES, ...MODULES].map((m, i) => (
            <span key={i} aria-hidden={i >= MODULES.length} className="rounded-full bg-paper-50 px-4 py-1.5 text-sm font-semibold text-ink-700 ring-1 ring-line">{m}</span>
          ))}
        </div>
      </section>

      {/* ───────────── Features */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-8 sm:py-28">
        <SectionHead eyebrow="Product" title="Everything a hospital day needs" body="One record per patient, shared by the people treating them, from the front desk to discharge." />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [CalendarClock, "OPD and tokens", "Slots without double-booking, walk-ins, check-in and a waiting-room display that calls the next token."],
            [Stethoscope, "Patient chart", "Vitals, signed notes with amendments, allergies front and centre, prescriptions and results in one view."],
            [BedDouble, "Wards and beds", "A live bed board: admit, transfer, discharge, and cleaning handoffs that never lose a bed."],
            [FlaskConical, "Laboratory", "Orders flow from the doctor to collection, processing and verification, with flagged results."],
            [Pill, "Pharmacy", "Dispense against prescriptions from the right batch, with expiry warnings and stock levels."],
            [ReceiptIndianRupee, "Billing and GST", "Charges post automatically. Payments, refunds and receipts are idempotent: a double tap never charges twice."],
          ].map(([Icon, title, body]) => {
            const I = Icon as typeof CalendarClock;
            return (
              <li key={title as string} className="group rounded-2xl border border-line bg-paper-50 p-6 transition-shadow hover:shadow-[0_18px_40px_-24px_rgba(8,18,33,0.45)]">
                <span className="grid size-10 place-items-center rounded-xl bg-navy-900 text-teal-100"><I className="size-5" aria-hidden /></span>
                <h3 className="mt-4 text-lg font-bold">{title as string}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-500">{body as string}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ───────────── Role tour */}
      <section className="border-y border-line bg-paper-50">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-8 sm:py-28">
          <SectionHead eyebrow="For every role" title="Everyone sees exactly their work" body="Seven roles, each with its own home screen. Reception never sees clinical notes; billing never sees diagnoses." />
          <div className="mt-10"><RoleTour /></div>
        </div>
      </section>

      {/* ───────────── Isolation */}
      <section id="isolation" className="scroll-mt-8 bg-paper-100">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">
          <div>
            <SectionHead eyebrow="Multi-hospital" title="Each hospital is its own world" body="Your hospital gets its own sign-in page, staff, patients, numbering, price lists and audit trail. No one at another hospital can see or touch them, and neither can we." />
            <ul className="mt-8 grid gap-3 text-[15px]">
              {[
                "Every database query is limited to one hospital automatically, and refuses to run without one.",
                "The database itself rejects any record that does not belong to a hospital.",
                "Your administrator adds your doctors and staff. Each person gets their own login.",
              ].map((t) => (
                <li key={t} className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-teal-700" aria-hidden /><span className="text-ink-700">{t}</span></li>
              ))}
            </ul>
          </div>
          <IsolationDiagram />
        </div>
      </section>

      {/* ───────────── Security */}
      <section id="security" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-8 sm:py-28">
        <SectionHead eyebrow="Security" title="Private by design, not by policy" center />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [KeyRound, "Personal sign-ins", "Temporary passwords must be replaced at first sign-in. Repeated failures lock the account."],
            [Lock, "Least access", "Reception never sees clinical notes; billing never sees diagnoses. Checked on the server, every time."],
            [ScrollText, "Full audit trail", "Who did what and when, including denied attempts, without copying clinical details into logs."],
            [Smartphone, "Sessions that end", "Idle sessions expire, and suspending a hospital signs its staff out at once."],
          ].map(([Icon, title, body]) => {
            const I = Icon as typeof KeyRound;
            return (
              <li key={title as string} className="rounded-2xl border border-line p-6">
                <I className="size-5 text-teal-700" aria-hidden />
                <h3 className="mt-3 font-bold">{title as string}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{body as string}</p>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ───────────── FAQ */}
      <section className="mx-auto max-w-3xl px-4 pb-20 sm:px-8 sm:pb-28">
        <SectionHead eyebrow="Questions" title="Good to know" center />
        <div className="mt-10 divide-y divide-line rounded-2xl border border-line bg-paper-50">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-ink-900">
                {q}<span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-paper-200 text-ink-500 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-500">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ───────────── How it works */}
      <section className="bg-navy-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-8 sm:py-24">
          <h2 className="font-display text-[38px] leading-none sm:text-[48px]">Live in a day</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              [Building2, "We open your hospital", "You get your own sign-in page and an administrator account."],
              [UserPlus, "Add your team", "Your administrator adds doctors, nurses, lab, pharmacy and billing staff."],
              [ArrowRight, "Start seeing patients", "Register the first patient and hand out tokens. Nothing to install."],
            ].map(([Icon, title, body], i) => {
              const I = Icon as typeof Building2;
              return (
                <li key={title as string} className="rounded-2xl bg-white/[0.04] p-6 ring-1 ring-white/10">
                  <div className="flex items-center gap-3"><span className="font-display text-[28px] leading-none text-teal-100">0{i + 1}</span><I className="size-5 text-white/60" aria-hidden /></div>
                  <h3 className="mt-4 text-lg font-bold">{title as string}</h3>
                  <p className="mt-1.5 text-[15px] text-white/65">{body as string}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <CtaBand />
      <SiteFooter />
    </div>
  );
}

function SectionHead({ eyebrow, title, body, center }: { eyebrow: string; title: string; body?: string; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="text-sm font-bold uppercase tracking-[0.12em] text-teal-700">{eyebrow}</p>
      <h2 className="mt-3 font-display text-[40px] leading-[1.02] tracking-tight sm:text-[52px]">{title}</h2>
      {body && <p className="mt-4 text-[17px] leading-relaxed text-ink-500">{body}</p>}
    </div>
  );
}


/** A static, fictional slice of the OPD queue, drawn in HTML so it stays sharp and light. */
function ProductPreview() {
  const rows = [
    { t: 14, name: "Aarav D.", doc: "Dr. Iyer · OPD 3", s: "In consultation", c: "bg-teal-500/20 text-teal-100" },
    { t: 15, name: "Fatima S.", doc: "Dr. Iyer · OPD 3", s: "Checked in", c: "bg-white/10 text-white/80" },
    { t: 9, name: "Ishaan G.", doc: "Dr. Kapoor · OPD 7", s: "Vitals done", c: "bg-[#3e5170]/50 text-[#d6deeb]" },
    { t: 16, name: "Zoya M.", doc: "Dr. Mehra · OPD 4", s: "Booked 11:45", c: "bg-white/5 text-white/60" },
  ];
  return (
    <div className="relative" aria-label="Product preview with fictional patients" role="img">
      <div aria-hidden className="absolute -inset-6 rounded-[32px] bg-gradient-to-br from-teal-500/30 via-transparent to-transparent blur-2xl" />
      <div className="relative overflow-hidden rounded-2xl bg-navy-900/90 shadow-[0_40px_100px_-30px_rgba(0,0,0,0.8)] ring-1 ring-white/15 backdrop-blur">
        <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-3">
          <span className="size-2.5 rounded-full bg-white/20" /><span className="size-2.5 rounded-full bg-white/20" /><span className="size-2.5 rounded-full bg-white/20" />
          <span className="ml-3 rounded-md bg-white/5 px-2.5 py-0.5 text-[12px] text-white/50">/h/your-hospital · OPD queue</span>
        </div>
        <div className="grid grid-cols-3 gap-3 p-4">
          {[["Waiting", "6"], ["With doctor", "3"], ["Seen today", "41"]].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/10">
              <p className="text-[12px] text-white/55">{k}</p>
              <p className="mt-1 text-[26px] font-bold leading-none tnum">{v}</p>
            </div>
          ))}
        </div>
        <ul className="divide-y divide-white/10 border-t border-white/10 pb-8">
          {rows.map((r) => (
            <li key={r.t} className="flex items-center gap-3 px-4 py-3">
              <span className="token-face grid h-9 w-12 place-items-center rounded-lg bg-white text-[17px] font-bold text-navy-950">{r.t}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{r.name}</p>
                <p className="truncate text-[13px] text-white/55">{r.doc}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${r.c}`}>{r.s}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="absolute -bottom-10 -left-6 hidden rounded-xl bg-paper-50 px-4 py-3 text-ink-900 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)] sm:block">
        <p className="text-[12px] font-semibold text-teal-700">Now calling</p>
        <p className="font-display text-[28px] leading-none">Token 14 · OPD 3</p>
      </div>
    </div>
  );
}

function IsolationDiagram() {
  const hospitals = [["Riverside", "142 staff"], ["Hillview", "38 staff"], ["Coastal", "61 staff"]];
  return (
    <div className="rounded-3xl border border-line bg-paper-50 p-6 shadow-[0_30px_70px_-40px_rgba(8,18,33,0.5)]" role="img" aria-label="Three fictional hospitals, each with its own separate patients, staff and billing">
      <div className="mx-auto w-fit rounded-full bg-navy-900 px-4 py-1.5 text-[13px] font-semibold text-white">{PRODUCT} platform</div>
      <div aria-hidden className="mx-auto h-6 w-px bg-line-strong" />
      <div className="grid grid-cols-3 gap-3">
        {hospitals.map(([n, s]) => (
          <div key={n} className="rounded-2xl border border-line bg-paper-100 p-3">
            <p className="flex items-center gap-1.5 text-sm font-bold"><Building2 className="size-4 text-teal-700" aria-hidden />{n}</p>
            <p className="text-[12px] text-ink-500">{s}</p>
            <ul className="mt-3 grid gap-1.5 text-[12px]">
              {["Patients", "Staff", "Billing", "Audit"].map((x) => <li key={x} className="rounded-md bg-paper-50 px-2 py-1 text-ink-700 ring-1 ring-line">{x}</li>)}
            </ul>
            <p className="mt-3 flex items-center gap-1 text-[12px] font-semibold text-teal-700"><Lock className="size-3.5" aria-hidden />Sealed</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const MODULES = ["Registration", "OPD tokens", "Appointments", "Patient chart", "Vitals", "Signed notes", "Prescriptions", "Laboratory", "Pharmacy and stock", "Wards and beds", "Admissions", "Discharge", "GST billing", "Receipts", "Audit trail", "Waiting-room display"];

const FAQ: [string, string][] = [
  ["Do we need to install anything?", "No. It runs in any modern browser on desktops, tablets and phones. Your hospital gets its own sign-in page the day you start."],
  ["Can other hospitals see our patients?", "No. Every record belongs to one hospital, every query is limited to it automatically, and the database itself refuses records without a hospital. Even the platform owner sees only counts."],
  ["How do doctors and staff get access?", "Your administrator adds each person with their role. Everyone gets their own login and must set their own password at first sign-in."],
  ["What happens if we stop?", "Your hospital can be suspended without deleting anything, and your data can be exported for you."],
  ["Does it handle GST and receipts?", "Yes. Charges post automatically with GST per line, and receipts and invoices print in a clean A4 format."],
];
