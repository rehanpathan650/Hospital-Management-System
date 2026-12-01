import "server-only";
import { prisma } from "./db";
import { folioFor, getSettings } from "./services";
import { fromISO, hotelToday, toISO } from "./dates";
import { nextActionFor } from "./next-action";
import { guestName } from "./utils";

/** Everything the reservation panel and transaction page need, serialised. */
export async function reservationDetail(id: string, opts: { includeBilling: boolean }) {
  const settings = await getSettings();
  const today = hotelToday(settings.timezone);
  const res = await prisma.reservation.findUnique({
    where: { id },
    include: { guest: true, room: true, roomType: true },
  });
  if (!res) return null;
  const { reservation, summary } = await folioFor(id);
  const ci = toISO(res.checkIn);
  const co = toISO(res.checkOut);
  const roomBlocked = res.roomId
    ? !!(await prisma.maintenanceBlock.findFirst({
        where: { roomId: res.roomId, active: true, startDate: { lt: fromISO(co) }, endDate: { gt: fromISO(ci > today ? ci : today) } },
      }))
    : false;
  const next = nextActionFor({
    status: res.status,
    checkIn: ci,
    checkOut: co,
    roomNumber: res.room?.number ?? null,
    roomStatus: res.room?.housekeepingStatus ?? null,
    roomBlocked,
    balance: summary.balance,
    today,
  });
  const audit = await prisma.auditLog.findMany({
    where: { entityType: "Reservation", entityId: id },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { user: { select: { name: true } } },
  });
  return {
    today,
    settings: { name: settings.name, addonTaxBps: settings.addonTaxBps, timezone: settings.timezone },
    id: res.id,
    code: res.code,
    status: res.status,
    checkIn: ci,
    checkOut: co,
    adults: res.adults,
    children: res.children,
    rate: res.rate,
    source: res.source,
    isWalkIn: res.isWalkIn,
    arrivalTime: res.arrivalTime,
    notes: res.notes,
    cancelReason: res.cancelReason,
    balanceOverride: res.balanceOverride,
    invoiceNumber: res.invoiceNumber,
    checkedInAt: res.checkedInAt?.toISOString() ?? null,
    checkedOutAt: res.checkedOutAt?.toISOString() ?? null,
    roomType: { id: res.roomType.id, name: res.roomType.name, capacity: res.roomType.capacity, baseRate: res.roomType.baseRate },
    room: res.room ? { id: res.room.id, number: res.room.number, floor: res.room.floor, housekeepingStatus: res.room.housekeepingStatus, blocked: roomBlocked } : null,
    guest: {
      id: res.guest.id,
      name: guestName(res.guest),
      firstName: res.guest.firstName,
      lastName: res.guest.lastName,
      phone: res.guest.phone,
      email: res.guest.email,
      idType: res.guest.idType,
      idNumber: res.guest.idNumber,
      vip: res.guest.vip,
      notes: res.guest.notes,
    },
    next,
    billing: opts.includeBilling
      ? {
          summary,
          charges: reservation.charges.map((c) => ({
            id: c.id,
            type: c.type,
            description: c.description,
            amount: c.amount,
            taxBps: c.taxBps,
            taxAmount: c.taxAmount,
            serviceDate: toISO(c.serviceDate),
            void: c.void,
          })),
          payments: reservation.payments.map((p) => ({
            id: p.id,
            kind: p.kind,
            method: p.method,
            amount: p.amount,
            reference: p.reference,
            note: p.note,
            createdAt: p.createdAt.toISOString(),
          })),
        }
      : null,
    history: audit.map((a) => ({ id: a.id, action: a.action, by: a.user?.name ?? "System", reason: a.reason, at: a.createdAt.toISOString() })),
  };
}

export type ReservationDetail = NonNullable<Awaited<ReturnType<typeof reservationDetail>>>;
