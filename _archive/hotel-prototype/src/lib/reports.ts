import "server-only";
import { prisma } from "./db";
import { addDays, fromISO, nightsBetween, toISO, type ISODate } from "./dates";
import { outstandingBalances } from "./ops";
import { getSettings } from "./services";

export type ReportKind = "occupancy" | "revenue" | "payments" | "outstanding";
export const REPORT_KINDS: ReportKind[] = ["occupancy", "revenue", "payments", "outstanding"];

export type Report = { columns: string[]; rows: (string | number)[][]; totals?: (string | number)[]; money: number[] };

const rupees = (p: number) => (p / 100).toFixed(2);

export async function buildReport(kind: ReportKind, from: ISODate, to: ISODate): Promise<Report> {
  const settings = await getSettings();
  if (kind === "occupancy") {
    const [rooms, stays, blocks] = await Promise.all([
      prisma.room.count({ where: { active: true } }),
      prisma.reservation.findMany({
        where: { status: { in: ["CHECKED_IN", "CHECKED_OUT", "CONFIRMED", "TENTATIVE"] }, checkIn: { lt: fromISO(to) }, checkOut: { gt: fromISO(from) } },
        select: { checkIn: true, checkOut: true, status: true },
      }),
      prisma.maintenanceBlock.findMany({ where: { active: true, startDate: { lt: fromISO(to) }, endDate: { gt: fromISO(from) } }, select: { startDate: true, endDate: true } }),
    ]);
    const rows = nightsBetween(from, to).map((d) => {
      const ooo = blocks.filter((b) => toISO(b.startDate) <= d && d < toISO(b.endDate)).length;
      const sold = stays.filter((s) => (s.status === "CHECKED_IN" || s.status === "CHECKED_OUT") && toISO(s.checkIn) <= d && d < toISO(s.checkOut)).length;
      const booked = stays.filter((s) => (s.status === "CONFIRMED" || s.status === "TENTATIVE") && toISO(s.checkIn) <= d && d < toISO(s.checkOut)).length;
      const avail = rooms - ooo;
      return [d, avail, sold, booked, avail ? `${(((sold + booked) / avail) * 100).toFixed(1)}%` : "0%"];
    });
    const avail = rows.reduce((a, r) => a + (r[1] as number), 0);
    const sold = rows.reduce((a, r) => a + (r[2] as number), 0);
    const booked = rows.reduce((a, r) => a + (r[3] as number), 0);
    return { columns: ["Date", "Available rooms", "Occupied (in house/departed)", "Booked (not yet arrived)", "Occupancy"], rows, totals: ["Total", avail, sold, booked, avail ? `${(((sold + booked) / avail) * 100).toFixed(1)}%` : "0%"], money: [] };
  }
  if (kind === "revenue") {
    const [charges, rooms] = await Promise.all([
      prisma.charge.findMany({ where: { void: false, serviceDate: { gte: fromISO(from), lt: fromISO(to) } }, select: { type: true, amount: true, taxAmount: true, serviceDate: true } }),
      prisma.room.count({ where: { active: true } }),
    ]);
    const rows = nightsBetween(from, to).map((d) => {
      const day = charges.filter((c) => toISO(c.serviceDate) === d);
      const room = day.filter((c) => c.type === "ROOM");
      const roomRev = room.reduce((a, c) => a + c.amount, 0);
      const other = day.filter((c) => c.type !== "ROOM").reduce((a, c) => a + c.amount, 0);
      const tax = day.reduce((a, c) => a + c.taxAmount, 0);
      return [d, room.length, roomRev, room.length ? Math.round(roomRev / room.length) : 0, rooms ? Math.round(roomRev / rooms) : 0, other, tax];
    });
    const sum = (i: number) => rows.reduce((a, r) => a + (r[i] as number), 0);
    const nights = sum(1);
    return {
      columns: ["Date", "Room nights", "Room revenue", "ADR", "RevPAR", "Add-ons & discounts", "GST"],
      rows,
      totals: ["Total", nights, sum(2), nights ? Math.round(sum(2) / nights) : 0, rooms && rows.length ? Math.round(sum(2) / (rooms * rows.length)) : 0, sum(5), sum(6)],
      money: [2, 3, 4, 5, 6],
    };
  }
  if (kind === "payments") {
    const list = await prisma.$queryRaw<{ day: Date; method: string; kind: string; total: bigint; n: bigint }[]>`
      SELECT ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${settings.timezone})::date AS day, method::text, kind::text, SUM(amount)::bigint AS total, COUNT(*)::bigint AS n
      FROM "Payment"
      WHERE ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${settings.timezone})::date >= ${fromISO(from)}::date
        AND ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${settings.timezone})::date < ${fromISO(to)}::date
      GROUP BY 1, 2, 3 ORDER BY 1, 2`;
    const methods = ["CASH", "UPI", "CARD_TERMINAL", "BANK_TRANSFER"];
    const days = nightsBetween(from, to);
    const rows = days.map((d) => {
      const day = list.filter((x) => toISO(x.day) === d);
      const per = methods.map((m) => day.filter((x) => x.method === m && x.kind === "PAYMENT").reduce((a, x) => a + Number(x.total), 0));
      const refunds = day.filter((x) => x.kind === "REFUND").reduce((a, x) => a + Number(x.total), 0);
      return [d, ...per, refunds, per.reduce((a, b) => a + b, 0) - refunds];
    });
    const sum = (i: number) => rows.reduce((a, r) => a + (r[i] as number), 0);
    return { columns: ["Date", "Cash", "UPI", "Card terminal", "Bank transfer", "Refunds", "Net collected"], rows, totals: ["Total", sum(1), sum(2), sum(3), sum(4), sum(5), sum(6)], money: [1, 2, 3, 4, 5, 6] };
  }
  // outstanding
  const o = await outstandingBalances();
  const rows = o.rows
    .filter((r) => r.checkIn < to && r.checkOut >= from)
    .map((r) => [r.code, r.guest, r.room ?? "", r.status === "CHECKED_IN" ? "In house" : "Departed", `${r.checkIn} → ${r.checkOut}`, r.balance, r.override ?? ""]);
  return { columns: ["Reservation", "Guest", "Room", "Status", "Stay", "Balance", "Manager override"], rows, totals: ["Total", "", "", "", "", rows.reduce((a, r) => a + (r[5] as number), 0), ""], money: [5] };
}

export function toCSV(r: Report): string {
  const esc = (v: string | number) => {
    const s = String(v);
    // Neutralise spreadsheet formula injection.
    const safe = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const fmt = (row: (string | number)[]) => row.map((v, i) => (r.money.includes(i) && typeof v === "number" ? rupees(v) : v)).map(esc).join(",");
  return [r.columns.map(esc).join(","), ...r.rows.map(fmt), ...(r.totals ? [fmt(r.totals)] : [])].join("\r\n") + "\r\n";
}

export function defaultRange(today: ISODate) {
  return { from: addDays(today, -13), to: addDays(today, 1) };
}
