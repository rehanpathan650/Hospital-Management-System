import Link from "next/link";
import { Search, UserPlus, AlertTriangle, ChevronLeft, ChevronRight, BedDouble, Activity, CalendarPlus, Footprints, ShieldCheck } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { toISO, hotelToday, fromISO } from "@/lib/dates";
import { getSettings, patientIdsByPhone } from "@/lib/hms";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Patients" };
export const dynamic = "force-dynamic";

const PAGE = 50;
const dayMonthYear = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const COUNT_CAP = 1000;

const ageOf = (dob: Date, today: string) => {
  const [ty, tm, td] = today.split("-").map(Number);
  const y = dob.getUTCFullYear(), m = dob.getUTCMonth() + 1, d = dob.getUTCDate();
  const years = ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
  return years >= 2 ? `${years} y` : `${Math.max(0, (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0))} mo`;
};

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const user = await requirePage("patient.search");
  const sp = await searchParams;
  const s = await getSettings();
  const today = hotelToday(s.timezone);
  const term = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  // Lab and pharmacy staff see name, MRN and allergies only.
  const full = can(user.role, "patient.demographics");
  const canFrontDesk = can(user.role, "opd.manage");
  const where: Prisma.PatientWhereInput | undefined = term
    ? {
        OR: [
          { mrn: { contains: term.toUpperCase() } },
          { firstName: { contains: term, mode: "insensitive" } },
          { lastName: { contains: term, mode: "insensitive" } },
          ...(full ? [{ id: { in: await patientIdsByPhone(term) } }] : []),
        ],
      }
    : undefined;
  // Server-side pagination; only the columns the list shows are selected. Counting is capped.
  const [rows, total] = await Promise.all([
    prisma.patient.findMany({
      where,
      select: { id: true, mrn: true, firstName: true, lastName: true, sex: true, dob: true, phone: true, allergies: true, allergiesReviewed: true },
      orderBy: term ? [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
    }),
    prisma.patient.count({ where, take: COUNT_CAP + 1 }),
  ]);
  if (term) await audit(prisma, { userId: user.id, action: "PATIENT_SEARCHED", entityType: "Patient", entityId: "-", details: { results: Math.min(total, COUNT_CAP), page } });

  // Where each patient on this page is now, and when they last came in (scoped to this page's ids).
  const ids = rows.map((r) => r.id);
  const [lastVisits, activeToday, admitted] = full && ids.length ? await Promise.all([
    prisma.appointment.groupBy({ by: ["patientId"], where: { patientId: { in: ids }, status: { in: ["COMPLETED", "CHECKED_IN", "IN_CONSULTATION"] } }, _max: { date: true } }),
    prisma.appointment.findMany({ where: { patientId: { in: ids }, date: fromISO(today), status: { in: ["CHECKED_IN", "IN_CONSULTATION", "BOOKED"] } }, select: { patientId: true, status: true, token: true } }),
    prisma.admission.findMany({ where: { patientId: { in: ids }, status: "ADMITTED" }, select: { patientId: true, assignments: { where: { endedAt: null }, select: { bed: { select: { label: true } } } } } }),
  ]) : [[], [], []];
  const lastVisit = new Map(lastVisits.map((v) => [v.patientId, v._max.date]));
  const nowAt = (id: string) => {
    const adm = admitted.find((a) => a.patientId === id);
    if (adm) return { icon: BedDouble, text: `Admitted${adm.assignments[0] ? `, bed ${adm.assignments[0].bed.label}` : ""}`, cls: "bg-navy-900 text-white" };
    const v = activeToday.find((a) => a.patientId === id);
    if (v?.status === "IN_CONSULTATION") return { icon: Activity, text: `With doctor, token ${v.token}`, cls: "bg-teal-600 text-white" };
    if (v?.status === "CHECKED_IN") return { icon: Activity, text: `Waiting, token ${v.token}`, cls: "bg-warn-bg text-warn" };
    if (v?.status === "BOOKED") return { icon: CalendarPlus, text: "Booked today", cls: "bg-paper-200 text-ink-700" };
    return null;
  };
  const visitText = (d: Date | null | undefined) => {
    if (!d) return "No visits yet";
    const iso = toISO(d);
    if (iso === today) return "Today";
    const days = Math.round((fromISO(today).getTime() - d.getTime()) / 86_400_000);
    return days === 1 ? "Yesterday" : days < 31 ? `${days} days ago` : dayMonthYear.format(d);
  };

  const capped = total > COUNT_CAP;
  const pages = Math.max(1, Math.ceil(Math.min(total, COUNT_CAP) / PAGE));
  const link = (p: number) => `/patients?${new URLSearchParams({ ...(term ? { q: term } : {}), page: String(p) })}`;
  return (
    <>
      <PageHeader eyebrow="Records" title="Patients">
        {can(user.role, "patient.register") && <Button asChild variant="primary"><Link href="/patients/new"><UserPlus /> Register patient</Link></Button>}
      </PageHeader>
      <div className="border-b border-line bg-paper-50 px-4 py-4 md:px-8">
        <form className="flex max-w-3xl gap-2" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-400" aria-hidden />
            <input name="q" defaultValue={term} maxLength={80} placeholder={full ? "Name, MRN or mobile number" : "Name or MRN"} aria-label="Search patients" autoFocus className="h-12 w-full rounded-lg border border-line-strong bg-white pl-11 pr-3 text-base focus-visible:border-teal-500 focus-visible:outline-2 focus-visible:outline-teal-500" />
          </div>
          <Button type="submit" variant="primary" size="lg">Search</Button>
        </form>
        <p className="tnum mt-2 text-sm text-ink-500" aria-live="polite">
          {term
            ? capped ? `${COUNT_CAP.toLocaleString("en-IN")}+ matches. Add more of the name, MRN or number to narrow it down.` : `${total} ${total === 1 ? "match" : "matches"} for “${term}”`
            : capped ? `${COUNT_CAP.toLocaleString("en-IN")}+ patients, newest first. Search to find a record.` : `${total} patients, newest first`}
          {term && <> · <Link href="/patients" className="font-semibold text-teal-700 underline-offset-4 hover:underline">Clear search</Link></>}
        </p>
      </div>

      <div className="px-4 py-5 md:px-8">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
            <p className="text-lg font-bold">No patient matches “{term}”</p>
            <p className="mt-1 text-ink-500">Check the spelling, or search by MRN{full ? " or mobile number" : ""}.</p>
            {can(user.role, "patient.register") && <Button asChild variant="primary" className="mt-4"><Link href={`/patients/new?q=${encodeURIComponent(term)}`}><UserPlus /> Register “{term}” as a new patient</Link></Button>}
          </div>
        ) : (
          <ul className="overflow-hidden rounded-xl border border-line bg-paper-50">
            {rows.map((p) => {
              const here = full ? nowAt(p.id) : null;
              const name = `${p.firstName} ${p.lastName}`.trim();
              return (
                <li key={p.id} className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-5 gap-y-2 border-b border-line px-4 py-3 last:border-0 hover:bg-paper-100 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_300px]">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {full ? <Link href={`/patients/${p.id}`} className="truncate text-[16px] font-bold underline-offset-4 hover:text-teal-700 hover:underline">{name}</Link> : <span className="truncate text-[16px] font-bold">{name}</span>}
                      {here && <span className={cn("inline-flex items-center gap-1 rounded px-1.5 text-xs font-bold leading-5", here.cls)}><here.icon className="size-3.5" aria-hidden />{here.text}</span>}
                    </p>
                    <p className="text-sm text-ink-500"><span className="token-face tnum text-ink-700">{p.mrn}</span>{full && <>, {ageOf(p.dob, today)}, {p.sex.toLowerCase()}</>}</p>
                  </div>
                  <div className="min-w-0 text-sm">
                    {p.allergies.length ? (
                      <span className="flex flex-wrap gap-1">{p.allergies.map((a) => <span key={a} className="inline-flex items-center gap-1 rounded bg-alert px-1.5 font-semibold leading-5 text-white"><AlertTriangle className="size-3" aria-hidden />{a}</span>)}</span>
                    ) : p.allergiesReviewed ? <span className="inline-flex items-center gap-1 text-ok"><ShieldCheck className="size-4" aria-hidden />No known allergies</span>
                      : <span className="inline-flex items-center gap-1 font-semibold text-warn"><AlertTriangle className="size-4" aria-hidden />Allergies not recorded</span>}
                  </div>
                  {full ? (
                    <div className="tnum min-w-0 text-sm">
                      <p>Born {dayMonthYear.format(p.dob)}</p>
                      <p className="text-ink-500">{p.phone}</p>
                      <p className="text-ink-500">Last visit: <span className="text-ink-700">{visitText(lastVisit.get(p.id))}</span></p>
                    </div>
                  ) : <div />}
                  <div className="flex flex-wrap gap-1.5 lg:justify-end">
                    {canFrontDesk && !here && <Button size="sm" asChild><Link href={`/opd?walkin=1&patient=${p.id}`}><Footprints /> Walk-in</Link></Button>}
                    {canFrontDesk && <Button size="sm" asChild><Link href={`/opd?book=1&patient=${p.id}`}><CalendarPlus /> Book</Link></Button>}
                    {full && <Button size="sm" variant="ghost" asChild><Link href={`/patients/${p.id}`}>Open</Link></Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="tnum mt-4 flex items-center justify-end gap-2 text-sm">
            {page > 1 ? <Button size="sm" asChild><Link href={link(page - 1)}><ChevronLeft /> Previous</Link></Button> : <Button size="sm" disabled><ChevronLeft /> Previous</Button>}
            <span className="text-ink-500">Page {page} of {pages}</span>
            {page < pages ? <Button size="sm" asChild><Link href={link(page + 1)}>Next <ChevronRight /></Link></Button> : <Button size="sm" disabled>Next <ChevronRight /></Button>}
          </nav>
        )}
      </div>
    </>
  );
}
