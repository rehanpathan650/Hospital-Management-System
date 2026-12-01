import Link from "next/link";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/services";
import { PageHeader } from "@/components/page-header";
import { Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

const KEY = ["RESERVATION_CANCELLED", "NO_SHOW", "ROOM_CHANGED", "REFUND", "MANAGER_OVERRIDE", "CHARGE_VOIDED", "DISCOUNT_APPLIED", "RATE_CHANGED", "CHECKED_IN", "CHECKED_OUT", "STAY_EXTENDED", "MAINTENANCE_BLOCK"];

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string }> }) {
  await requirePage("audit.view");
  const { action } = await searchParams;
  const s = await getSettings();
  const logs = await prisma.auditLog.findMany({
    where: action ? { action } : { action: { in: ["RESERVATION_CANCELLED", "NO_SHOW", "ROOM_CHANGED", "ROOM_ASSIGNED", "REFUND", "MANAGER_OVERRIDE", "CHARGE_VOIDED", "DISCOUNT_APPLIED", "RATE_CHANGED", "STAY_EXTENDED", "STAY_SHORTENED", "DATES_CHANGED", "MAINTENANCE_BLOCK", "MAINTENANCE_CLEARED", "SETTINGS_UPDATED", "USER_CREATED", "USER_UPDATED", "CHECKED_IN", "CHECKED_OUT", "WALK_IN"] } },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const resIds = logs.filter((l) => l.entityType === "Reservation").map((l) => l.entityId);
  const res = await prisma.reservation.findMany({ where: { id: { in: resIds } }, select: { id: true, code: true, guest: { select: { firstName: true, lastName: true } } } });
  const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: s.timezone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <PageHeader eyebrow="Manager" title="Audit log" />
      <form className="flex items-end gap-2 border-b border-line px-4 py-3 md:px-6">
        <Select name="action" defaultValue={action ?? ""} aria-label="Filter by action" className="w-64">
          <option value="">Sensitive actions</option>
          {KEY.map((k) => <option key={k} value={k}>{k.replaceAll("_", " ").toLowerCase()}</option>)}
        </Select>
        <Button type="submit">Filter</Button>
      </form>
      <div className="overflow-x-auto px-4 py-4 md:px-6">
        <table className="w-full min-w-[760px] rounded-lg border border-line bg-ivory-50 text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.06em] text-ink-500">
              <th className="px-4 py-2 font-medium">When</th><th className="py-2 font-medium">Action</th><th className="py-2 font-medium">By</th><th className="py-2 font-medium">Record</th><th className="px-4 py-2 font-medium">Reason / details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => {
              const r = res.find((x) => x.id === l.entityId);
              return (
                <tr key={l.id} className="border-b border-line align-top last:border-0">
                  <td className="tnum whitespace-nowrap px-4 py-2 text-ink-500">{fmt.format(l.createdAt)}</td>
                  <td className="py-2 font-medium capitalize">{l.action.replaceAll("_", " ").toLowerCase()}</td>
                  <td className="py-2">{l.user?.name ?? "System"}</td>
                  <td className="py-2">{r ? <Link className="hover:underline" href={`/reservations/${r.id}`}><span className="font-mono text-xs">{r.code}</span> · {r.guest.firstName} {r.guest.lastName}</Link> : <span className="text-ink-500">{l.entityType}</span>}</td>
                  <td className="max-w-md px-4 py-2 text-ink-700">
                    {l.reason && <div>{l.reason}</div>}
                    {l.details && <div className="break-all font-mono text-[11px] text-ink-500">{JSON.stringify(l.details)}</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {logs.length === 0 && <p className="py-8 text-center text-ink-500">No entries.</p>}
      </div>
    </>
  );
}
