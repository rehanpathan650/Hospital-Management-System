import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/services";
import { addDays, fromISO, hotelToday, isISODate, toISO } from "@/lib/dates";
import { guestName } from "@/lib/utils";
import { summarizeFolio } from "@/lib/folio";
import type { ReservationStatus } from "@prisma/client";
import { RoomBoard, type BoardData } from "@/components/board/room-board";

export const metadata = { title: "Room Board" };

const STATUSES: ReservationStatus[] = ["TENTATIVE", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED", "NO_SHOW"];

export default async function BoardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePage("board.view");
  const sp = await searchParams;
  const settings = await getSettings();
  const today = hotelToday(settings.timezone);
  const start = sp.start && isISODate(sp.start) ? sp.start : addDays(today, -2);
  const days = [7, 14, 21, 30].includes(Number(sp.days)) ? Number(sp.days) : 14;
  const end = addDays(start, days);
  const typeId = sp.type || "";
  const statusFilter = (sp.status ?? "").split(",").filter((s): s is ReservationStatus => STATUSES.includes(s as ReservationStatus));
  const showStatuses: ReservationStatus[] = statusFilter.length ? statusFilter : ["TENTATIVE", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT"];

  const [types, rooms, reservations, blocks, tasks] = await Promise.all([
    prisma.roomType.findMany({ orderBy: { baseRate: "asc" } }),
    prisma.room.findMany({
      where: { active: true, ...(typeId ? { roomTypeId: typeId } : {}) },
      include: { roomType: true },
      orderBy: [{ floor: "asc" }, { number: "asc" }],
    }),
    prisma.reservation.findMany({
      where: { checkIn: { lt: fromISO(end) }, checkOut: { gt: fromISO(start) }, status: { in: showStatuses } },
      include: { guest: true, charges: { select: { type: true, amount: true, taxAmount: true, void: true } }, payments: { select: { kind: true, amount: true } } },
    }),
    prisma.maintenanceBlock.findMany({ where: { active: true, startDate: { lt: fromISO(end) }, endDate: { gt: fromISO(start) } } }),
    prisma.housekeepingTask.findMany({ where: { status: { not: "DONE" } }, select: { roomId: true, priority: true } }),
  ]);

  const unassigned = reservations.filter((r) => !r.roomId && (!typeId || r.roomTypeId === typeId));

  const data: BoardData = {
    today,
    start,
    days,
    typeId,
    statuses: statusFilter,
    types: types.map((t) => ({ id: t.id, name: t.name, code: t.code, baseRate: t.baseRate, capacity: t.capacity })),
    rooms: rooms.map((r) => ({
      id: r.id,
      number: r.number,
      floor: r.floor,
      typeId: r.roomTypeId,
      typeCode: r.roomType.code,
      typeName: r.roomType.name,
      hk: r.housekeepingStatus,
      openTask: tasks.some((t) => t.roomId === r.id),
    })),
    bookings: reservations
      .filter((r) => r.roomId)
      .map((r) => ({
        id: r.id,
        code: r.code,
        roomId: r.roomId!,
        checkIn: toISO(r.checkIn),
        checkOut: toISO(r.checkOut),
        status: r.status,
        guest: guestName(r.guest),
        vip: r.guest.vip,
        balance: r.status === "CHECKED_IN" || r.status === "CHECKED_OUT" ? summarizeFolio(r.charges, r.payments).balance : 0,
        adults: r.adults + r.children,
      })),
    unassigned: unassigned.map((r) => ({
      id: r.id,
      code: r.code,
      checkIn: toISO(r.checkIn),
      checkOut: toISO(r.checkOut),
      status: r.status,
      guest: guestName(r.guest),
      typeId: r.roomTypeId,
      typeName: types.find((t) => t.id === r.roomTypeId)?.name ?? "",
    })),
    blocks: blocks.map((b) => ({ id: b.id, roomId: b.roomId, start: toISO(b.startDate), end: toISO(b.endDate), reason: b.reason })),
  };

  return <RoomBoard data={data} initialOpen={sp.r ?? null} />;
}
