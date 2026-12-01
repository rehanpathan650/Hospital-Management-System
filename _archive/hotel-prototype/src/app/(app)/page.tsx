import Link from "next/link";
import { ArrowRight, BedDouble, Brush, Crown, DoorClosed, DoorOpen, IndianRupee, Plus, UserPlus, Wrench, AlertTriangle, Clock3, CheckCircle2 } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { opsSnapshot, type OpsRow } from "@/lib/ops";
import { fmtDate, hotelNowTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { DeniedNotice } from "@/components/page-header";
import { PriorityTag, RoomState } from "@/components/status";
import { cn } from "@/lib/utils";

export const metadata = { title: "Today" };
export const dynamic = "force-dynamic";

type Item = { key: string; who: React.ReactNode; time: string; reason: React.ReactNode; tone: "alert" | "warn" | "ok"; action: { label: string; href: string } };

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requirePage("dashboard.view");
  const sp = await searchParams;
  const s = await opsSnapshot();
  const now = hotelNowTime(s.settings.timezone);

  const who = (r: OpsRow) => (
    <>
      <span className="font-medium text-ink-900">{r.vip && <Crown className="mr-1 inline size-3.5 -translate-y-px text-brass-500" aria-label="VIP" />}{r.guest}</span>
      <span className="tnum text-ink-500"> · {r.room ? `Room ${r.room}` : r.roomType}</span>
    </>
  );

  // 1. Arrivals that need something before they can check in
  const arrivalItems: Item[] = s.arrivals.map((r) => {
    if (r.status === "TENTATIVE") return { key: r.id, who: who(r), time: r.eta ?? "—", reason: "Tentative hold — confirm or release", tone: "warn", action: { label: "Review", href: `/reservations/${r.id}` } };
    if (!r.room) return { key: r.id, who: who(r), time: r.eta ?? "—", reason: <>No room assigned · {r.roomType}</>, tone: "warn", action: { label: "Assign room", href: `/reservations/${r.id}?do=checkin` } };
    if (r.roomStatus === "MAINTENANCE") return { key: r.id, who: who(r), time: r.eta ?? "—", reason: <span className="inline-flex items-center gap-1"><Wrench className="size-3.5" aria-hidden />Room {r.room} is out of order — move guest</span>, tone: "alert", action: { label: "Move room", href: `/reservations/${r.id}?do=edit` } };
    if (r.roomStatus === "DIRTY" || r.roomStatus === "IN_PROGRESS") return { key: r.id, who: who(r), time: r.eta ?? "—", reason: <span className="inline-flex items-center gap-1"><Brush className="size-3.5" aria-hidden />Waiting on a clean room ({r.roomStatus === "DIRTY" ? "dirty" : "being cleaned"})</span>, tone: "alert", action: { label: "Reassign", href: `/reservations/${r.id}?do=checkin` } };
    return { key: r.id, who: who(r), time: r.eta ?? "—", reason: <span className="inline-flex items-center gap-1 text-clean"><CheckCircle2 className="size-3.5" aria-hidden />Room ready{r.projectedBalance > 0 ? ` · ${formatMoney(r.projectedBalance)} to collect` : ""}</span>, tone: "ok", action: { label: "Check in", href: `/reservations/${r.id}?do=checkin` } };
  });
  arrivalItems.sort((a, b) => ({ alert: 0, warn: 1, ok: 2 })[a.tone] - ({ alert: 0, warn: 1, ok: 2 })[b.tone]);

  // 2. Departures, balances first
  const departureItems: Item[] = s.departures
    .map((r): Item => r.balance > 0
      ? { key: r.id, who: who(r), time: s.settings.checkOutTime, reason: <span className="text-dirty">{formatMoney(r.balance)} balance due</span>, tone: "alert", action: { label: "Collect", href: `/reservations/${r.id}?do=payment` } }
      : { key: r.id, who: who(r), time: s.settings.checkOutTime, reason: "Settled — ready to check out", tone: "ok", action: { label: "Check out", href: `/reservations/${r.id}?do=checkout` } })
    .sort((a, b) => (a.tone === "alert" ? -1 : 1) - (b.tone === "alert" ? -1 : 1));

  // 3. Housekeeping that gates arrivals
  const hkGating = s.hkTasks.filter((t) => t.arrival).sort((a, b) => (a.arrival!.date + (a.arrival!.eta ?? "23:59")).localeCompare(b.arrival!.date + (b.arrival!.eta ?? "23:59")));

  const overdue = s.overdue;

  return (
    <div className="flex flex-col">
      <DeniedNotice show={sp.denied === "1"} />
      <header className="flex flex-wrap items-end justify-between gap-3 px-4 pb-3 pt-5 md:px-6">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-brass-700">{s.settings.name}</div>
          <h1 className="font-serif text-[28px] leading-tight">Today, {fmtDate(s.today, "long")}</h1>
          <p className="text-sm text-ink-500">Shift handover · {now} IST · signed in as {user.name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="primary"><Link href="/board?new=1"><Plus /> New reservation</Link></Button>
          <Button asChild><Link href="/reservations/new?walkin=1"><UserPlus /> Walk-in</Link></Button>
          <Button asChild><Link href="/front-desk?tab=arrivals"><DoorOpen /> Check in</Link></Button>
          <Button asChild><Link href="/front-desk?tab=departures"><DoorClosed /> Check out</Link></Button>
        </div>
      </header>

      {/* Compact summary strip — each metric opens its filtered view */}
      <nav aria-label="Today at a glance" className="mx-4 mb-5 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-ivory-50 sm:grid-cols-3 md:mx-6 lg:grid-cols-6">
        {[
          { label: "Occupancy", value: `${s.occupancyPct}%`, sub: `${s.rooms.occupied} of ${s.rooms.sellable} sellable`, href: "/board" },
          { label: "Arrivals", value: s.arrivals.length, sub: `${arrivalItems.filter((a) => a.tone !== "ok").length} need attention`, href: "/front-desk?tab=arrivals" },
          { label: "Departures", value: s.departures.length, sub: `${departureItems.filter((d) => d.tone === "alert").length} with balance`, href: "/front-desk?tab=departures" },
          { label: "In house", value: s.inHouse.length, sub: "guests checked in", href: "/front-desk?tab=inhouse" },
          { label: "To clean", value: s.rooms.dirty, sub: `${s.rooms.blocked} out of order`, href: "/housekeeping" },
          { label: "Outstanding", value: formatMoney(s.outstanding.total), sub: `${s.outstanding.rows.length} folios`, href: user.role === "ADMIN" ? "/reports?tab=outstanding" : "/front-desk?tab=inhouse" },
        ].map((m) => (
          <Link key={m.label} href={m.href} className="group flex flex-col border-b border-r border-line px-4 py-2.5 transition-colors hover:bg-ivory-200 lg:border-b-0">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-500">{m.label}</span>
            <span className="tnum text-xl font-semibold text-ink-900">{m.value}</span>
            <span className="flex items-center justify-between text-xs text-ink-500">{m.sub}<ArrowRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden /></span>
          </Link>
        ))}
      </nav>

      <div className="grid gap-5 px-4 pb-8 md:px-6 xl:grid-cols-2">
        <WorkList
          title="Arrivals"
          icon={<DoorOpen className="size-4" aria-hidden />}
          count={s.arrivals.length}
          items={arrivalItems}
          empty="No arrivals today."
          viewAll="/front-desk?tab=arrivals"
          timeLabel="ETA"
        />
        <WorkList
          title="Departures"
          icon={<DoorClosed className="size-4" aria-hidden />}
          count={s.departures.length}
          items={departureItems}
          empty="No departures today."
          viewAll="/front-desk?tab=departures"
          timeLabel="Due out"
        />

        <section aria-labelledby="hk-gate" className="rounded-lg border border-line bg-ivory-50">
          <SectionHead id="hk-gate" title="Housekeeping that affects arrivals" icon={<Brush className="size-4" aria-hidden />} count={hkGating.length} href="/housekeeping" />
          {hkGating.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-ink-500">No open cleaning tasks are holding up an arrival.</p>
          ) : (
            <ul className="divide-y divide-line">
              {hkGating.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="tnum w-11 text-lg font-semibold">{t.room}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm"><PriorityTag p={t.priority} /> <span>{t.type}</span> <RoomState status={t.roomStatus as never} /></div>
                    <div className="truncate text-xs text-ink-500">For {t.arrival!.guest} · {t.arrival!.date === s.today ? "today" : "tomorrow"}{t.arrival!.eta ? ` ${t.arrival!.eta}` : ""}</div>
                  </div>
                  <Button size="sm" asChild><Link href="/housekeeping">Open queue</Link></Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="exc" className="rounded-lg border border-line bg-ivory-50">
          <SectionHead id="exc" title="Other exceptions" icon={<AlertTriangle className="size-4" aria-hidden />} count={overdue.length + s.inHouse.filter((r) => r.balance > 0 && r.checkOut > s.today).length} />
          <ul className="divide-y divide-line text-sm">
            {overdue.map((r) => (
              <Row key={r.id} who={who(r)} time={fmtDate(r.checkIn)} reason={<span className="text-cancelled">Didn&apos;t arrive — mark no-show or extend</span>} action={{ label: "Resolve", href: `/reservations/${r.id}` }} tone="alert" />
            ))}
            {s.inHouse.filter((r) => r.balance > 0 && r.checkOut > s.today).map((r) => (
              <Row key={r.id} who={who(r)} time={`out ${fmtDate(r.checkOut)}`} reason={<span className="inline-flex items-center gap-1"><IndianRupee className="size-3.5" aria-hidden />{formatMoney(r.balance)} on folio</span>} action={{ label: "Record payment", href: `/reservations/${r.id}?do=payment` }} tone="warn" />
            ))}
            {overdue.length === 0 && s.inHouse.every((r) => r.balance <= 0 || r.checkOut <= s.today) && <li className="px-4 py-6 text-center text-ink-500">Nothing else needs attention.</li>}
          </ul>
        </section>
      </div>

      <p className="px-6 pb-6 text-xs text-ink-500">
        <BedDouble className="mr-1 inline size-3.5" aria-hidden />Room revenue posted today {formatMoney(s.revenueToday)} · collected today {formatMoney(s.paymentsToday)}
      </p>
    </div>
  );
}

function SectionHead({ id, title, icon, count, href }: { id: string; title: string; icon: React.ReactNode; count: number; href?: string }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
      <h2 id={id} className="flex items-center gap-2 font-serif text-lg">{icon}{title} <span className="tnum rounded-full bg-ivory-200 px-2 font-sans text-xs font-semibold text-ink-700">{count}</span></h2>
      {href && <Link className="text-xs font-medium text-brass-700 hover:underline" href={href}>View all</Link>}
    </div>
  );
}

function Row({ who, time, reason, action, tone }: Omit<Item, "key">) {
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[minmax(0,1.3fr)_64px_minmax(0,1.4fr)_auto]">
      <div className="min-w-0 truncate text-sm">{who}</div>
      <div className="tnum flex items-center gap-1 text-xs text-ink-500 max-sm:order-3"><Clock3 className="size-3" aria-hidden />{time}</div>
      <div className={cn("min-w-0 text-sm max-sm:order-4 max-sm:col-span-2", tone === "alert" ? "text-dirty" : tone === "warn" ? "text-tentative" : "text-ink-700")}>{reason}</div>
      <Button size="sm" variant={tone === "ok" ? "primary" : "secondary"} asChild className="max-sm:order-2 max-sm:row-span-1">
        <Link href={action.href}>{action.label}</Link>
      </Button>
    </li>
  );
}

function WorkList({ title, icon, count, items, empty, viewAll, timeLabel }: { title: string; icon: React.ReactNode; count: number; items: Item[]; empty: string; viewAll: string; timeLabel: string }) {
  const id = `wl-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="rounded-lg border border-line bg-ivory-50">
      <SectionHead id={id} title={title} icon={icon} count={count} href={viewAll} />
      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-ink-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-line" aria-label={`${title}, ${timeLabel} shown`}>
          {items.map(({ key, ...it }) => <Row key={key} {...it} />)}
        </ul>
      )}
    </section>
  );
}
