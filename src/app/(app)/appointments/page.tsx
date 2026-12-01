import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings, slotsFor, nowHHMM } from "@/lib/hms";
import { addDays, fmtDate, fromISO, hotelToday, isISODate } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ScrollToNow } from "./scroll-to-now";

export const metadata = { title: "Schedule" };
export const dynamic = "force-dynamic";

const EDGE: Record<string, string> = {
  BOOKED: "border-l-navy-700 bg-paper-50",
  CHECKED_IN: "border-l-warn bg-warn-bg",
  IN_CONSULTATION: "border-l-teal-600 bg-teal-50",
  COMPLETED: "border-l-ok bg-ok-bg/60 text-ink-500",
};
const STATE: Record<string, string> = { BOOKED: "Booked", CHECKED_IN: "Waiting", IN_CONSULTATION: "With doctor", COMPLETED: "Seen" };

/** Day schedule: doctors as columns, slots as rows. Open future slots book straight into the OPD drawer. */
export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ date?: string; dept?: string }> }) {
  const user = await requirePage("opd.queue");
  const sp = await searchParams;
  const s = await getSettings();
  const today = hotelToday(s.timezone);
  const date = sp.date && isISODate(sp.date) ? sp.date : today;
  const isToday = date === today;
  const now = nowHHMM(s.timezone);
  const canBook = can(user.role, "opd.manage");
  const [departments, doctors, appts] = await Promise.all([
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.doctor.findMany({ where: sp.dept ? { departmentId: sp.dept } : {}, include: { user: true, department: true }, orderBy: [{ department: { name: "asc" } }, { user: { name: "asc" } }] }),
    prisma.appointment.findMany({ where: { date: fromISO(date), status: { notIn: ["CANCELLED", "NO_SHOW"] } }, select: { id: true, doctorId: true, slotTime: true, token: true, status: true, patient: { select: { firstName: true, lastName: true } } } }),
  ]);
  const grids = await Promise.all(doctors.map((d) => slotsFor(d.id, date)));
  const times = [...new Set(grids.flatMap((g) => g.slots.map((x) => x.time)))].sort();
  const nowRow = isToday ? times.filter((t) => t <= now).at(-1) : undefined;
  const q = (over: Record<string, string>) => `/appointments?${new URLSearchParams({ date, ...(sp.dept ? { dept: sp.dept } : {}), ...over })}`;

  return (
    <>
      <PageHeader eyebrow={isToday ? "Schedule, today" : "Schedule"} title={fmtDate(date, "long")}>
        {canBook && <Button asChild variant="primary"><Link href="/opd?book=1">Book appointment</Link></Button>}
      </PageHeader>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-paper-50 px-4 py-3 md:px-8">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Day">
          <Button size="icon" variant="secondary" asChild><Link aria-label="Previous day" href={q({ date: addDays(date, -1) })}><ChevronLeft /></Link></Button>
          <Button size="sm" variant={isToday ? "navy" : "secondary"} asChild><Link href={q({ date: today })} aria-current={isToday ? "date" : undefined}>Today</Link></Button>
          <Button size="icon" variant="secondary" asChild><Link aria-label="Next day" href={q({ date: addDays(date, 1) })}><ChevronRight /></Link></Button>
          <form className="ml-1 flex items-center gap-1">
            {sp.dept && <input type="hidden" name="dept" value={sp.dept} />}
            <input type="date" name="date" defaultValue={date} aria-label="Go to date" className="h-10 rounded-md border border-line-strong bg-white px-2 text-sm" />
            <Button size="sm" type="submit">Go</Button>
          </form>
        </div>
        <nav aria-label="Departments" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 scrollbar-thin md:mx-0 md:px-0">
          {[{ id: "", name: "All departments" }, ...departments].map((d) => (
            <Link key={d.id || "all"} href={`/appointments?${new URLSearchParams({ date, ...(d.id ? { dept: d.id } : {}) })}`} aria-current={(sp.dept ?? "") === d.id ? "page" : undefined} className={cn("flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg border px-3 text-sm font-semibold", (sp.dept ?? "") === d.id ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-white hover:bg-paper-200")}>{d.name}</Link>
          ))}
        </nav>
      </div>

      <div className="px-4 py-4 md:px-8">
        {times.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-6 py-12 text-center text-ink-500">No OPD sessions on this day{sp.dept ? " for this department" : ""}. Try another day.</p>
        ) : (
          <div data-schedule className="max-h-[calc(100dvh-210px)] overflow-auto rounded-xl border border-line bg-paper-50 scrollbar-thin">
            {nowRow && <ScrollToNow />}
            <table className="border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 top-0 z-30 border-b border-r border-line bg-paper-100 px-3 py-2 text-left text-xs font-semibold text-ink-500">Time</th>
                  {doctors.map((d, i) => {
                    const bookable = grids[i].slots.length;
                    const booked = appts.filter((a) => a.doctorId === d.id && a.slotTime).length;
                    return (
                      <th key={d.id} className="sticky top-0 z-20 min-w-[200px] border-b border-l border-line bg-paper-100 px-3 py-2.5 text-left align-top">
                        <div className="font-bold">{d.user.name}</div>
                        <div className="text-xs font-normal text-ink-500">{d.department.name}, {d.room}</div>
                        <div className="mt-1.5 flex items-center gap-2 text-xs font-semibold text-ink-700">
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-300"><span className="block h-full bg-navy-900" style={{ width: `${bookable ? Math.min(100, (booked / bookable) * 100) : 0}%` }} /></span>
                          <span className="tnum">{booked}/{bookable}</span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {times.map((t) => (
                  <tr key={t} data-now={t === nowRow ? "" : undefined} className={cn(t === nowRow && "[&>td]:border-t-2 [&>td]:border-t-teal-500")}>
                    <th scope="row" className={cn("sticky left-0 z-10 border-b border-r border-line bg-paper-100 px-3 py-1 text-left", t === nowRow && "border-t-2 border-t-teal-500")}>
                      <span className={cn("token-face tnum text-sm", isToday && t < now && t !== nowRow ? "text-ink-400" : "text-ink-900")}>{t}</span>
                      {t === nowRow && <span className="ml-1.5 rounded bg-teal-600 px-1 text-[11px] font-bold text-white">Now</span>}
                    </th>
                    {doctors.map((d, i) => {
                      const slot = grids[i].slots.find((x) => x.time === t);
                      const a = appts.find((x) => x.doctorId === d.id && x.slotTime === t);
                      if (!slot) return <td key={d.id} className="hatch border-b border-l border-line" title="Not in session"><span className="sr-only">Not in session</span></td>;
                      return (
                        <td key={d.id} className="h-11 border-b border-l border-line p-1">
                          {a ? (
                            <Link href={`/opd?date=${date}&open=${a.id}`} title={`${STATE[a.status] ?? a.status}: ${a.patient.firstName} ${a.patient.lastName}`} className={cn("flex h-full items-center gap-2 rounded-md border-l-4 px-2 hover:brightness-95", EDGE[a.status] ?? "bg-paper-200")}>
                              <span className="token-face tnum shrink-0 rounded bg-navy-900 px-1 text-xs text-white">{a.token}</span>
                              <span className="min-w-0 flex-1 truncate font-semibold">{a.patient.firstName} {a.patient.lastName}</span>
                              <span className="sr-only">, {STATE[a.status] ?? a.status}</span>
                            </Link>
                          ) : slot.past || !canBook ? (
                            <span className="block h-full" aria-label={slot.past ? "Past, unused" : "Free"} />
                          ) : (
                            <Link href={`/opd?${new URLSearchParams({ book: "1", date, doctor: d.id, slot: t })}`} aria-label={`Book ${d.user.name} at ${t}`} className="group flex h-full items-center gap-1 rounded-md px-2 text-sm font-semibold text-ok hover:bg-teal-50 focus-visible:bg-teal-50">
                              <Plus className="size-3.5 opacity-60 group-hover:opacity-100" aria-hidden />Free
                            </Link>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-500" aria-label="Legend">
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm border-l-4 border-l-navy-700 bg-paper-50 ring-1 ring-line" />Booked</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm border-l-4 border-l-warn bg-warn-bg" />Waiting</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm border-l-4 border-l-teal-600 bg-teal-50" />With doctor</span>
          <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-sm border-l-4 border-l-ok bg-ok-bg" />Seen</span>
          <span className="inline-flex items-center gap-1.5"><span className="hatch size-3 rounded-sm" />Not in session</span>
        </p>
      </div>
    </>
  );
}
