import type { Prisma, PrismaClient, ReservationStatus } from "@prisma/client";
import { prisma } from "./db";
import { fromISO, nightsBetween, rangesOverlap, toISO, type ISODate } from "./dates";

type Tx = Prisma.TransactionClient | PrismaClient;

export const ACTIVE_STATUSES: ReservationStatus[] = ["TENTATIVE", "CONFIRMED", "CHECKED_IN"];

export type RoomAvailability = {
  id: string;
  number: string;
  floor: number;
  roomTypeId: string;
  roomTypeName: string;
  housekeepingStatus: string;
  free: boolean;
  blocked: boolean;
  blockReason: string | null;
  occupiedNow: boolean;
  conflictCode: string | null;
};

/**
 * Room-level availability for [checkIn, checkOut). A room is free when it has
 * no overlapping active stay and no overlapping maintenance block.
 */
export async function roomAvailability(
  checkIn: ISODate,
  checkOut: ISODate,
  opts: { excludeReservationId?: string; tx?: Tx } = {},
): Promise<RoomAvailability[]> {
  const db = opts.tx ?? prisma;
  const [rooms, stays, blocks] = await Promise.all([
    db.room.findMany({ where: { active: true }, include: { roomType: true }, orderBy: [{ floor: "asc" }, { number: "asc" }] }),
    db.reservation.findMany({
      where: {
        roomId: { not: null },
        status: { in: ACTIVE_STATUSES },
        checkIn: { lt: fromISO(checkOut) },
        checkOut: { gt: fromISO(checkIn) },
        ...(opts.excludeReservationId ? { id: { not: opts.excludeReservationId } } : {}),
      },
      select: { roomId: true, code: true, status: true },
    }),
    db.maintenanceBlock.findMany({
      where: { active: true, startDate: { lt: fromISO(checkOut) }, endDate: { gt: fromISO(checkIn) } },
      select: { roomId: true, reason: true },
    }),
  ]);
  const inHouse = await db.reservation.findMany({ where: { status: "CHECKED_IN", roomId: { not: null } }, select: { roomId: true } });
  const occupied = new Set(inHouse.map((r) => r.roomId));
  return rooms.map((r) => {
    const stay = stays.find((s) => s.roomId === r.id);
    const block = blocks.find((b) => b.roomId === r.id);
    return {
      id: r.id,
      number: r.number,
      floor: r.floor,
      roomTypeId: r.roomTypeId,
      roomTypeName: r.roomType.name,
      housekeepingStatus: r.housekeepingStatus,
      free: !stay && !block,
      blocked: !!block,
      blockReason: block?.reason ?? null,
      occupiedNow: occupied.has(r.id),
      conflictCode: stay?.code ?? null,
    };
  });
}

/**
 * Night-by-night sellable count for a room type over [checkIn, checkOut).
 * Counts assigned stays by the room's type and unassigned stays by booked type.
 */
export async function typeAvailability(
  roomTypeId: string,
  checkIn: ISODate,
  checkOut: ISODate,
  opts: { excludeReservationId?: string; tx?: Tx } = {},
): Promise<{ minAvailable: number; total: number; perNight: { date: ISODate; available: number }[] }> {
  const db = opts.tx ?? prisma;
  const rooms = await db.room.findMany({ where: { active: true, roomTypeId }, select: { id: true } });
  const roomIds = new Set(rooms.map((r) => r.id));
  const [stays, blocks] = await Promise.all([
    db.reservation.findMany({
      where: {
        status: { in: ACTIVE_STATUSES },
        checkIn: { lt: fromISO(checkOut) },
        checkOut: { gt: fromISO(checkIn) },
        OR: [{ roomId: { in: [...roomIds] } }, { roomId: null, roomTypeId }],
        ...(opts.excludeReservationId ? { id: { not: opts.excludeReservationId } } : {}),
      },
      select: { checkIn: true, checkOut: true },
    }),
    db.maintenanceBlock.findMany({
      where: { active: true, roomId: { in: [...roomIds] }, startDate: { lt: fromISO(checkOut) }, endDate: { gt: fromISO(checkIn) } },
      select: { startDate: true, endDate: true },
    }),
  ]);
  const perNight = nightsBetween(checkIn, checkOut).map((date) => {
    const used =
      stays.filter((s) => rangesOverlap(toISO(s.checkIn), toISO(s.checkOut), date, addOne(date))).length +
      blocks.filter((b) => rangesOverlap(toISO(b.startDate), toISO(b.endDate), date, addOne(date))).length;
    return { date, available: rooms.length - used };
  });
  return { total: rooms.length, minAvailable: perNight.length ? Math.min(...perNight.map((n) => n.available)) : rooms.length, perNight };
}

function addOne(d: ISODate) {
  const x = fromISO(d);
  x.setUTCDate(x.getUTCDate() + 1);
  return toISO(x);
}

/** Serialise inventory decisions for one room type across concurrent requests. */
export async function lockRoomType(tx: Prisma.TransactionClient, roomTypeId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"roomtype:" + roomTypeId}))`;
}
