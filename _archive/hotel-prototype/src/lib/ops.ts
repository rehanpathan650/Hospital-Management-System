import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { getSettings } from "./services";
import { addDays, fromISO, hotelToday, toISO, type ISODate } from "./dates";
import { summarizeFolio, quoteStay } from "./folio";
import { guestName } from "./utils";
import { nextActionFor } from "./next-action";

const withMoney = {
  guest: true,
  room: true,
  roomType: true,
  charges: { select: { type: true, amount: true, taxAmount: true, void: true } },
  payments: { select: { kind: true, amount: true } },
} satisfies Prisma.ReservationInclude;

type ResWithMoney = Prisma.ReservationGetPayload<{ include: typeof withMoney }>;

export type OpsRow = {
  id: string;
  code: string;
  guest: string;
  vip: boolean;
  phone: string;
  room: string | null;
  roomStatus: string | null;
  roomType: string;
  checkIn: ISODate;
  checkOut: ISODate;
  status: ResWithMoney["status"];
  eta: string | null;
  balance: number;
  projectedBalance: number;
  next: ReturnType<typeof nextActionFor>;
  nights: number;
};

export async function opsSnapshot() {
  const settings = await getSettings();
  const today = hotelToday(settings.timezone);
  const t = fromISO(today);
  const [arrivalsRaw, inHouseRaw, rooms, blocks, tasks, overdue] = await Promise.all([
    prisma.reservation.findMany({ where: { status: { in: ["CONFIRMED", "TENTATIVE"] }, checkIn: t }, include: withMoney, orderBy: [{ arrivalTime: "asc" }] }),
    prisma.reservation.findMany({ where: { status: "CHECKED_IN" }, include: withMoney, orderBy: { checkOut: "asc" } }),
    prisma.room.findMany({ where: { active: true }, select: { id: true, number: true, floor: true, housekeepingStatus: true } }),
    prisma.maintenanceBlock.findMany({ where: { active: true, startDate: { lte: t }, endDate: { gt: t } }, select: { roomId: true, reason: true } }),
    prisma.housekeepingTask.findMany({ where: { status: { not: "DONE" } }, include: { room: true }, orderBy: { createdAt: "asc" } }),
    prisma.reservation.findMany({ where: { status: { in: ["CONFIRMED", "TENTATIVE"] }, checkIn: { lt: t } }, include: withMoney }),
  ]);
  const blocked = new Set(blocks.map((b) => b.roomId));

  const toRow = (r: ResWithMoney): OpsRow => {
    const ci = toISO(r.checkIn);
    const co = toISO(r.checkOut);
    const pre = r.status === "CONFIRMED" || r.status === "TENTATIVE";
    const s = summarizeFolio(r.charges, r.payments, pre ? quoteStay(ci, co, r.rate, settings).total : 0);
    return {
      id: r.id,
      code: r.code,
      guest: guestName(r.guest),
      vip: r.guest.vip,
      phone: r.guest.phone,
      room: r.room?.number ?? null,
      roomStatus: r.room ? (blocked.has(r.room.id) ? "MAINTENANCE" : r.room.housekeepingStatus) : null,
      roomType: r.roomType.name,
      checkIn: ci,
      checkOut: co,
      status: r.status,
      eta: r.arrivalTime,
      balance: s.balance,
      projectedBalance: s.projectedBalance,
      nights: Math.round((r.checkOut.getTime() - r.checkIn.getTime()) / 86400000),
      next: nextActionFor({ status: r.status, checkIn: ci, checkOut: co, roomNumber: r.room?.number ?? null, roomStatus: r.room?.housekeepingStatus ?? null, roomBlocked: !!r.roomId && blocked.has(r.roomId), balance: s.balance, today }),
    };
  };

  const arrivals = arrivalsRaw.map(toRow);
  const inHouse = inHouseRaw.map(toRow);
  const departures = inHouse.filter((r) => r.checkOut <= today);
  const occupied = inHouse.length;
  const sellable = rooms.length - blocked.size;

  // Upcoming arrivals (today + tomorrow) by room, to rank housekeeping work.
  const upcoming = await prisma.reservation.findMany({
    where: { status: { in: ["CONFIRMED", "TENTATIVE"] }, roomId: { not: null }, checkIn: { gte: t, lte: fromISO(addDays(today, 1)) } },
    include: { guest: true },
  });
  const arrivalByRoom = new Map(upcoming.map((u) => [u.roomId!, { guest: guestName(u.guest), date: toISO(u.checkIn), eta: u.arrivalTime, code: u.code, id: u.id }]));

  const hkTasks = tasks.map((k) => ({
    id: k.id,
    roomId: k.roomId,
    room: k.room.number,
    floor: k.room.floor,
    roomStatus: blocked.has(k.roomId) ? "MAINTENANCE" : k.room.housekeepingStatus,
    type: k.type,
    priority: k.priority,
    status: k.status,
    notes: k.notes,
    createdAt: k.createdAt.toISOString(),
    startedAt: k.startedAt?.toISOString() ?? null,
    arrival: arrivalByRoom.get(k.roomId) ?? null,
    occupied: inHouseRaw.some((r) => r.roomId === k.roomId && toISO(r.checkOut) > today),
  }));

  const [revenueToday, paymentsToday] = await Promise.all([
    prisma.charge.aggregate({ where: { type: "ROOM", void: false, serviceDate: t }, _sum: { amount: true } }),
    paymentsBetween(today, addDays(today, 1), settings.timezone),
  ]);
  const outstanding = await outstandingBalances();

  return {
    today,
    settings,
    arrivals,
    overdue: overdue.map(toRow),
    inHouse,
    departures,
    hkTasks,
    rooms: { total: rooms.length, sellable, occupied, blocked: blocks.length, dirty: rooms.filter((r) => r.housekeepingStatus === "DIRTY" || r.housekeepingStatus === "IN_PROGRESS").length },
    occupancyPct: sellable ? Math.round((occupied / sellable) * 100) : 0,
    revenueToday: revenueToday._sum.amount ?? 0,
    paymentsToday,
    outstanding,
  };
}

/** Net payments (payments − refunds) recorded in [from, to) hotel-local dates. */
export async function paymentsBetween(from: ISODate, to: ISODate, tz: string) {
  const rows = await prisma.$queryRaw<{ total: bigint | null }[]>`
    SELECT COALESCE(SUM(CASE WHEN kind = 'PAYMENT' THEN amount ELSE -amount END), 0)::bigint AS total
    FROM "Payment"
    WHERE ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::date >= ${fromISO(from)}::date
      AND ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})::date < ${fromISO(to)}::date`;
  return Number(rows[0]?.total ?? 0);
}

export async function outstandingBalances() {
  const list = await prisma.reservation.findMany({
    where: { status: { in: ["CHECKED_IN", "CHECKED_OUT"] } },
    include: { guest: true, room: true, charges: { select: { type: true, amount: true, taxAmount: true, void: true } }, payments: { select: { kind: true, amount: true } } },
  });
  const rows = list
    .map((r) => ({
      id: r.id,
      code: r.code,
      guest: guestName(r.guest),
      room: r.room?.number ?? null,
      status: r.status,
      checkIn: toISO(r.checkIn),
      checkOut: toISO(r.checkOut),
      balance: summarizeFolio(r.charges, r.payments).balance,
      override: r.balanceOverride,
    }))
    .filter((r) => r.balance !== 0)
    .sort((a, b) => b.balance - a.balance);
  return { rows, total: rows.reduce((a, r) => a + r.balance, 0) };
}
