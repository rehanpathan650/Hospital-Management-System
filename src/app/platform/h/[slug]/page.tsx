import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, ArrowLeft, BedDouble, CalendarClock, ExternalLink, FlaskConical, Pill, ShieldAlert, ShieldCheck, UserPlus, Users } from "lucide-react";
import { requirePlatform } from "@/lib/auth";
import { hospitalUsage } from "@/lib/platform";
import { ROLE_LABEL } from "@/lib/permissions";
import { PRODUCT } from "@/lib/hospitals";
import { Mark } from "@/app/login/login-screen";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hospital usage" };

const fmt = new Intl.NumberFormat("en-IN");
const dayLabel = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const weekday = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

/** Usage for one hospital: counts and trends only. The platform owner never sees patient records here. */
export default async function HospitalUsagePage({ params }: { params: Promise<{ slug: string }> }) {
  await requirePlatform();
  const u = await hospitalUsage((await params).slug);
  if (!u) notFound();
  const max = Math.max(1, ...u.days.map((d) => d.visits));
  const total14 = u.days.reduce((n, d) => n + d.visits, 0);
  const occupancy = u.beds.total ? Math.round((u.beds.occupied / u.beds.total) * 100) : 0;
  const suspended = u.hospital.status === "SUSPENDED";

  return (
    <div className="min-h-dvh bg-paper-100">
      <header className="relative overflow-hidden bg-navy-950 text-white">
        <div aria-hidden className="animate-glow pointer-events-none absolute -right-24 -top-40 size-[520px] rounded-full bg-teal-500/20 blur-3xl" />
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <Link href="/platform" className="flex items-center gap-2.5"><Mark /><span className="text-[17px] font-bold tracking-tight">{PRODUCT}</span><span className="rounded-full bg-white/10 px-2 py-0.5 text-[12px] font-semibold text-teal-100 ring-1 ring-white/15">Platform</span></Link>
          <Link href="/platform" className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-white/85 ring-1 ring-white/20 hover:bg-white/10"><ArrowLeft className="size-4" aria-hidden />All hospitals</Link>
        </div>
        <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-8 sm:pt-10">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-teal-100">Hospital usage</p>
            {suspended
              ? <span className="inline-flex items-center gap-1 rounded-full bg-alert-bg px-2 py-0.5 text-[12px] font-semibold text-alert"><ShieldAlert className="size-3.5" aria-hidden />Suspended</span>
              : <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[12px] font-semibold text-teal-100"><ShieldCheck className="size-3.5" aria-hidden />Active</span>}
          </div>
          <h1 className="mt-2 font-display text-[40px] leading-[1.02] sm:text-[56px]">{u.hospital.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-white/65">
            <span>{u.hospital.address || "No address set"}</span>
            <a href={`/h/${u.hospital.slug}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-teal-100 hover:underline">/h/{u.hospital.slug}<ExternalLink className="size-3.5" aria-hidden /></a>
            <span>Customer since {new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(u.hospital.createdAt)}</span>
          </p>
        </div>
      </header>

      <main className="relative mx-auto -mt-16 max-w-6xl px-4 pb-16 sm:px-8">
        <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi icon={<UserPlus />} label="Patients registered" value={u.patients} sub={`${fmt.format(u.newPatients)} new in 30 days`} />
          <Kpi icon={<CalendarClock />} label="OPD visits, 14 days" value={total14} sub={`${fmt.format(Math.round(total14 / 14))} a day on average`} />
          <Kpi icon={<BedDouble />} label="Bed occupancy" value={occupancy} suffix="%" sub={`${u.inpatients} inpatients, ${u.beds.total} beds`} />
          <Kpi icon={<Activity />} label="Sign-ins, 7 days" value={u.signIns7} sub={u.lastActivity ? `Last activity ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(u.lastActivity)}` : "No activity yet"} />
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {/* Visits per day */}
          <section className="rounded-2xl border border-line bg-paper-50 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold text-ink-900">OPD visits per day</h2>
              <p className="text-sm text-ink-500">Last 14 days · cancelled and no-shows excluded</p>
            </div>
            <ol className="mt-6 flex h-48 items-end gap-1.5 sm:gap-2" aria-label="Visits per day">
              {u.days.map((d, i) => (
                <li key={d.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <span className="text-[11px] font-semibold text-ink-700 tnum">{d.visits || ""}</span>
                  <span className={`w-full rounded-t-md ${i === u.days.length - 1 ? "bg-teal-500" : "bg-navy-800 group-hover:bg-navy-700"}`} style={{ height: `${Math.max(2, (d.visits / max) * 100)}%` }} title={`${dayLabel(d.date)}: ${d.visits} visits`} />
                  <span className="text-[11px] text-ink-400">{weekday(d.date)}</span>
                  <span className="sr-only">{dayLabel(d.date)}: {d.visits} visits</span>
                </li>
              ))}
            </ol>
            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
              <Small label="Waiting today" value={u.today.waiting} />
              <Small label="With a doctor" value={u.today.withDoctor} />
              <Small label="Seen today" value={u.today.done} />
            </div>
          </section>

          {/* Beds */}
          <section className="rounded-2xl border border-line bg-paper-50 p-5">
            <h2 className="text-lg font-bold text-ink-900">Beds right now</h2>
            <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-paper-200" aria-hidden>
              {[["bg-navy-800", u.beds.occupied], ["bg-teal-500", u.beds.available], ["bg-warn", u.beds.cleaning], ["bg-ink-400", u.beds.out]].map(([c, n], i) => (
                <span key={i} className={c as string} style={{ width: `${u.beds.total ? ((n as number) / u.beds.total) * 100 : 0}%` }} />
              ))}
            </div>
            <ul className="mt-4 grid gap-2 text-sm">
              <Legend color="bg-navy-800" label="Occupied" value={u.beds.occupied} />
              <Legend color="bg-teal-500" label="Available" value={u.beds.available} />
              <Legend color="bg-warn" label="Being cleaned" value={u.beds.cleaning} />
              <Legend color="bg-ink-400" label="Reserved or out of service" value={u.beds.out} />
            </ul>
            <p className="mt-4 border-t border-line pt-3 text-sm text-ink-500">{fmt.format(u.admissions30)} admissions in the last 30 days.</p>
          </section>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-line bg-paper-50 p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink-900"><Users className="size-5 text-teal-700" aria-hidden />Active staff by role</h2>
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {u.staff.sort((a, b) => b.count - a.count).map((s) => (
                <li key={s.role} className="rounded-xl bg-paper-100 px-3 py-2.5 ring-1 ring-line">
                  <p className="text-[22px] font-bold leading-none text-ink-900 tnum">{s.count}</p>
                  <p className="mt-1 text-[13px] text-ink-500">{ROLE_LABEL[s.role]}</p>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-line bg-paper-50 p-5">
            <h2 className="text-lg font-bold text-ink-900">Services, last 30 days</h2>
            <ul className="mt-4 grid grid-cols-2 gap-3">
              <li className="rounded-xl bg-paper-100 p-4 ring-1 ring-line"><FlaskConical className="size-5 text-teal-700" aria-hidden /><p className="mt-2 text-[26px] font-bold leading-none tnum">{fmt.format(u.lab30)}</p><p className="mt-1 text-[13px] text-ink-500">Lab orders</p></li>
              <li className="rounded-xl bg-paper-100 p-4 ring-1 ring-line"><Pill className="size-5 text-teal-700" aria-hidden /><p className="mt-2 text-[26px] font-bold leading-none tnum">{fmt.format(u.rx30)}</p><p className="mt-1 text-[13px] text-ink-500">Prescriptions</p></li>
            </ul>
            <p className="mt-4 rounded-lg bg-teal-50 px-3 py-2.5 text-[13px] text-teal-700">Counts only. Patient names, notes, results and bills stay inside the hospital and are never shown here.</p>
          </section>
        </div>
      </main>
    </div>
  );
}

function Kpi({ icon, label, value, sub, suffix }: { icon: React.ReactNode; label: string; value: number; sub: string; suffix?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-paper-50 p-4 shadow-[0_12px_32px_-24px_rgba(8,18,33,0.5)] sm:p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-ink-500"><span className="grid size-7 place-items-center rounded-md bg-teal-50 text-teal-700 [&_svg]:size-4">{icon}</span>{label}</div>
      <p className="mt-3 text-[32px] font-bold leading-none tracking-tight text-ink-900 tnum">{fmt.format(value)}{suffix}</p>
      <p className="mt-1.5 truncate text-[13px] text-ink-500">{sub}</p>
    </div>
  );
}
function Small({ label, value }: { label: string; value: number }) {
  return <div><p className="text-[22px] font-bold leading-none text-ink-900 tnum">{value}</p><p className="mt-1 text-ink-500">{label}</p></div>;
}
function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  return <li className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-ink-700"><span className={`size-2.5 rounded-full ${color}`} aria-hidden />{label}</span><span className="font-semibold text-ink-900 tnum">{value}</span></li>;
}
