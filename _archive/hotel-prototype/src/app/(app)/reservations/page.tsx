import Link from "next/link";
import { Plus, Search, Crown } from "lucide-react";
import type { Prisma, ReservationStatus } from "@prisma/client";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fromISO, isISODate, toISO, fmtDate, diffDays } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { guestName } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { ResStatus } from "@/components/status";

export const metadata = { title: "Reservations" };
export const dynamic = "force-dynamic";

const STATUSES: ReservationStatus[] = ["TENTATIVE", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "NO_SHOW"];

export default async function ReservationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePage("reservation.view");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = STATUSES.includes(sp.status as ReservationStatus) ? (sp.status as ReservationStatus) : undefined;
  const from = sp.from && isISODate(sp.from) ? sp.from : undefined;
  const to = sp.to && isISODate(sp.to) ? sp.to : undefined;
  const type = sp.type || undefined;

  const where: Prisma.ReservationWhereInput = {
    ...(status ? { status } : {}),
    ...(type ? { roomTypeId: type } : {}),
    ...(from ? { checkOut: { gt: fromISO(from) } } : {}),
    ...(to ? { checkIn: { lt: fromISO(to) } } : {}),
    ...(q
      ? {
          OR: [
            { code: { contains: q.toUpperCase() } },
            { guest: { firstName: { contains: q, mode: "insensitive" } } },
            { guest: { lastName: { contains: q, mode: "insensitive" } } },
            { guest: { phone: { contains: q.replace(/\s/g, "") } } },
            { room: { number: q } },
          ],
        }
      : {}),
  };
  const [rows, types] = await Promise.all([
    prisma.reservation.findMany({ where, include: { guest: true, room: true, roomType: true }, orderBy: { checkIn: "desc" }, take: 200 }),
    prisma.roomType.findMany({ orderBy: { baseRate: "asc" } }),
  ]);

  return (
    <>
      <PageHeader eyebrow="Reservations" title="All bookings">
        <Button asChild><Link href="/reservations/new?walkin=1">Walk-in</Link></Button>
        <Button asChild variant="primary"><Link href="/reservations/new"><Plus /> New reservation</Link></Button>
      </PageHeader>
      <form className="flex flex-wrap items-end gap-2 border-b border-line px-4 py-3 md:px-6" role="search">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Guest name, phone, reservation ID or room" aria-label="Search reservations" className="pl-8" />
        </div>
        <Select name="status" defaultValue={status ?? ""} aria-label="Status" className="w-40">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ").toLowerCase()}</option>)}
        </Select>
        <Select name="type" defaultValue={type ?? ""} aria-label="Room type" className="w-40">
          <option value="">All room types</option>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <label className="flex items-center gap-1 text-xs text-ink-500">From <Input type="date" name="from" defaultValue={from} className="w-36" /></label>
        <label className="flex items-center gap-1 text-xs text-ink-500">To <Input type="date" name="to" defaultValue={to} className="w-36" /></label>
        <Button type="submit">Filter</Button>
        {(q || status || from || to || type) && <Button asChild variant="ghost"><Link href="/reservations">Clear</Link></Button>}
      </form>
      <div className="px-4 py-4 md:px-6">
        {rows.length === 0 ? (
          <EmptyState title="No reservations match">Try a different name, phone number or date range.</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line bg-ivory-50">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.06em] text-ink-500">
                  <th className="px-4 py-2 font-medium">Guest</th>
                  <th className="py-2 font-medium">ID</th>
                  <th className="py-2 font-medium">Stay</th>
                  <th className="py-2 font-medium">Room</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium">Source</th>
                  <th className="px-4 py-2 text-right font-medium">Rate</th>
                </tr>
              </thead>
              <tbody className="tnum">
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-0 hover:bg-ivory-200/60">
                    <td className="max-w-[260px] px-4 py-2">
                      <Link href={`/reservations/${r.id}`} className="block truncate font-medium hover:text-brass-700 hover:underline">
                        {r.guest.vip && <Crown className="mr-1 inline size-3.5 text-brass-500" aria-label="VIP" />}{guestName(r.guest)}
                      </Link>
                      <span className="text-xs text-ink-500">{r.guest.phone}</span>
                    </td>
                    <td className="py-2 font-mono text-xs">{r.code}</td>
                    <td className="py-2">{fmtDate(toISO(r.checkIn))} → {fmtDate(toISO(r.checkOut))} <span className="text-ink-500">· {diffDays(toISO(r.checkIn), toISO(r.checkOut))}n</span></td>
                    <td className="py-2">{r.room?.number ?? <span className="text-tentative">—</span>} <span className="text-xs text-ink-500">{r.roomType.code}</span></td>
                    <td className="py-2"><ResStatus status={r.status} /></td>
                    <td className="py-2 text-ink-700">{r.source}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(r.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length === 200 && <p className="mt-2 text-xs text-ink-500">Showing the latest 200 — narrow the filters to see more.</p>}
      </div>
    </>
  );
}
