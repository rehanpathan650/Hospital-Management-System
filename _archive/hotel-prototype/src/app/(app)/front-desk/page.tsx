import Link from "next/link";
import { Crown, Search, Wrench, Brush, CheckCircle2, UserPlus } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { opsSnapshot, type OpsRow } from "@/lib/ops";
import { fmtDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { ResStatus, RoomState } from "@/components/status";
import { cn } from "@/lib/utils";

export const metadata = { title: "Front desk" };
export const dynamic = "force-dynamic";

const TABS = [
  { key: "arrivals", label: "Arrivals" },
  { key: "inhouse", label: "In house" },
  { key: "departures", label: "Departures" },
] as const;

export default async function FrontDesk({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  await requirePage("frontdesk.operate");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as (typeof TABS)[number]["key"]) : "arrivals";
  const s = await opsSnapshot();
  const q = (sp.q ?? "").trim().toLowerCase();
  const lists: Record<typeof tab, OpsRow[]> = { arrivals: [...s.overdue, ...s.arrivals], inhouse: s.inHouse, departures: s.departures };
  const rows = lists[tab].filter((r) => !q || r.guest.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || r.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")) || r.room === q);

  return (
    <>
      <PageHeader eyebrow="Front desk" title={fmtDate(s.today, "long")}>
        <Button asChild><Link href="/reservations/new?walkin=1"><UserPlus /> Walk-in</Link></Button>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2 md:px-6">
        <nav className="flex gap-1" aria-label="Front desk views">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/front-desk?tab=${t.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn("rounded-md px-3 py-1.5 text-sm font-medium", tab === t.key ? "bg-ink-900 text-ivory-50" : "text-ink-700 hover:bg-ivory-200")}
            >
              {t.label} <span className="tnum ml-1 opacity-70">{lists[t.key].length}</span>
            </Link>
          ))}
        </nav>
        <form className="relative ml-auto w-full max-w-xs" role="search">
          <input type="hidden" name="tab" value={tab} />
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
          <Input name="q" defaultValue={sp.q} placeholder="Find guest, phone, ID or room" aria-label="Find a reservation" className="pl-8" />
        </form>
      </div>

      <div className="px-4 py-4 md:px-6">
        {rows.length === 0 ? (
          <EmptyState title={q ? "No matches" : tab === "arrivals" ? "No arrivals today" : tab === "inhouse" ? "Nobody is in house" : "No departures today"}>
            {q ? "Try another name, phone or reservation ID." : null}
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((r) => {
              const late = tab === "arrivals" && r.checkIn < s.today;
              let reason: React.ReactNode = null;
              let action = { label: r.next.label, href: `/reservations/${r.id}` };
              if (tab === "arrivals") {
                if (late) { reason = <span className="text-cancelled">Expected {fmtDate(r.checkIn)} — not arrived</span>; action = { label: "Resolve", href: `/reservations/${r.id}` }; }
                else if (!r.room) { reason = <span className="text-tentative">Needs a room</span>; action = { label: "Assign & check in", href: `/reservations/${r.id}?do=checkin` }; }
                else if (r.roomStatus === "MAINTENANCE") { reason = <span className="inline-flex items-center gap-1 text-dirty"><Wrench className="size-3.5" aria-hidden />Room out of order</span>; action = { label: "Move room", href: `/reservations/${r.id}?do=edit` }; }
                else if (r.roomStatus !== "CLEAN" && r.roomStatus !== "INSPECTED") { reason = <span className="inline-flex items-center gap-1 text-dirty"><Brush className="size-3.5" aria-hidden />Room not clean yet</span>; action = { label: "Choose clean room", href: `/reservations/${r.id}?do=checkin` }; }
                else { reason = <span className="inline-flex items-center gap-1 text-clean"><CheckCircle2 className="size-3.5" aria-hidden />Ready</span>; action = { label: r.status === "TENTATIVE" ? "Confirm" : "Check in", href: `/reservations/${r.id}${r.status === "TENTATIVE" ? "" : "?do=checkin"}` }; }
              } else if (tab === "departures" || tab === "inhouse") {
                if (r.balance > 0) { reason = <span className="text-dirty">{formatMoney(r.balance)} due</span>; action = { label: "Record payment", href: `/reservations/${r.id}?do=payment` }; }
                else { reason = <span className="text-clean">Settled</span>; action = { label: tab === "departures" ? "Check out" : "View folio", href: tab === "departures" ? `/reservations/${r.id}?do=checkout` : `/reservations/${r.id}#folio` }; }
              }
              return (
                <li key={r.id} className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-ivory-50 px-3 py-2.5 sm:grid-cols-[64px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <div className="tnum text-xl font-semibold">{r.room ?? <span className="text-sm text-tentative">—</span>}</div>
                  <div className="min-w-0">
                    <Link href={`/reservations/${r.id}`} className="block truncate font-medium hover:underline">{r.vip && <Crown className="mr-1 inline size-3.5 text-brass-500" aria-label="VIP" />}{r.guest}</Link>
                    <div className="tnum truncate text-xs text-ink-500">#{r.code} · {r.phone} · {r.roomType}</div>
                  </div>
                  <div className="tnum col-start-2 text-sm text-ink-700 sm:col-start-auto">
                    {fmtDate(r.checkIn)} → {fmtDate(r.checkOut)}{r.eta && tab === "arrivals" ? <span className="text-ink-500"> · ETA {r.eta}</span> : null}
                  </div>
                  <div className="col-start-2 flex flex-wrap items-center gap-1.5 text-sm sm:col-start-auto">
                    {reason}
                    {tab !== "arrivals" ? null : r.room && r.roomStatus && <RoomState status={r.roomStatus as never} className="max-sm:hidden" />}
                    {tab === "inhouse" && <ResStatus status={r.status} className="max-sm:hidden" />}
                  </div>
                  <Button size="sm" variant="primary" asChild className="col-start-3 row-span-2 row-start-1 sm:col-start-auto sm:row-span-1 sm:row-start-auto"><Link href={action.href}>{action.label}</Link></Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
