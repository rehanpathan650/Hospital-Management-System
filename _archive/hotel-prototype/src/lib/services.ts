import "server-only";
import { z } from "zod";
import type { PaymentMethod, Prisma, TaskPriority } from "@prisma/client";
import { prisma } from "./db";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { addDays, fromISO, hotelToday, isISODate, nightsBetween, toISO, type ISODate } from "./dates";
import { roomTaxBps, quoteStay, summarizeFolio } from "./folio";
import { taxFor, formatMoney } from "./money";
import { lockRoomType, typeAvailability, ACTIVE_STATUSES } from "./inventory";
import { verifyCredentials, type SessionUser } from "./auth";

type Tx = Prisma.TransactionClient;

export async function getSettings(tx: Tx | typeof prisma = prisma) {
  return (await tx.hotelSettings.findUnique({ where: { id: 1 } })) ?? (await tx.hotelSettings.create({ data: { id: 1 } }));
}

export async function today() {
  const s = await getSettings();
  return hotelToday(s.timezone);
}

const isoDate = z.string().refine(isISODate, "must be a valid date (YYYY-MM-DD)");

function genCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

// ---------------------------------------------------------------- guests

export const guestInput = z.object({
  firstName: z.string().trim().min(1, "is required").max(80),
  lastName: z.string().trim().max(80).default(""),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,18}$/, "must be a valid phone number"),
  email: z.string().trim().email().max(120).optional().or(z.literal("").transform(() => undefined)),
  idType: z.string().trim().max(40).optional(),
  idNumber: z.string().trim().max(40).optional(),
  address: z.string().trim().max(240).optional(),
  nationality: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(2000).optional(),
  vip: z.boolean().optional(),
});

export async function upsertGuest(user: SessionUser, guestId: string | null, raw: unknown) {
  const data = guestInput.parse(raw);
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) as typeof data;
  if (guestId) return prisma.guest.update({ where: { id: guestId }, data: clean });
  return prisma.guest.create({ data: { ...clean, lastName: clean.lastName ?? "" } });
}

// ---------------------------------------------------------------- reservations

export const reservationInput = z
  .object({
    guestId: z.string().optional(),
    guest: guestInput.optional(),
    roomTypeId: z.string().min(1, "choose a room type"),
    roomId: z.string().optional().nullable(),
    checkIn: isoDate,
    checkOut: isoDate,
    adults: z.coerce.number().int().min(1).max(10),
    children: z.coerce.number().int().min(0).max(10).default(0),
    ratePaise: z.coerce.number().int().min(0).optional(),
    source: z.string().trim().max(40).default("Direct"),
    arrivalTime: z.string().trim().max(10).optional(),
    notes: z.string().trim().max(2000).default(""),
    status: z.enum(["CONFIRMED", "TENTATIVE"]).default("CONFIRMED"),
    walkIn: z.boolean().default(false),
  })
  .refine((v) => v.checkOut > v.checkIn, { message: "Departure must be after arrival", path: ["checkOut"] })
  .refine((v) => v.guestId || v.guest, { message: "Choose or add a guest", path: ["guest"] });

export async function quote(raw: { roomTypeId: string; checkIn: string; checkOut: string; ratePaise?: number; excludeReservationId?: string }) {
  if (!isISODate(raw.checkIn) || !isISODate(raw.checkOut) || raw.checkOut <= raw.checkIn) {
    throw new DomainError("Choose an arrival date and a later departure date.", "VALIDATION");
  }
  const [settings, type] = await Promise.all([getSettings(), prisma.roomType.findUnique({ where: { id: raw.roomTypeId } })]);
  if (!type) throw new DomainError("Unknown room type.");
  const rate = raw.ratePaise ?? type.baseRate;
  const q = quoteStay(raw.checkIn, raw.checkOut, rate, settings);
  const avail = await typeAvailability(type.id, raw.checkIn, raw.checkOut, { excludeReservationId: raw.excludeReservationId });
  return { ...q, roomType: { id: type.id, name: type.name, capacity: type.capacity, baseRate: type.baseRate }, availability: avail };
}

async function assertRoomAssignable(tx: Tx, roomId: string, checkIn: ISODate, checkOut: ISODate, requireClean: boolean) {
  const room = await tx.room.findUnique({ where: { id: roomId } });
  if (!room || !room.active) throw new DomainError("That room doesn't exist or is inactive.");
  const block = await tx.maintenanceBlock.findFirst({
    where: { roomId, active: true, startDate: { lt: fromISO(checkOut) }, endDate: { gt: fromISO(checkIn) } },
  });
  if (block) throw new DomainError(`Room ${room.number} is out of order (${block.reason}) and can't be assigned.`, "MAINTENANCE");
  if (requireClean && !(room.housekeepingStatus === "CLEAN" || room.housekeepingStatus === "INSPECTED")) {
    throw new DomainError(`Room ${room.number} is ${room.housekeepingStatus.toLowerCase().replace("_", " ")}. Assign a clean room or wait for housekeeping.`, "NOT_CLEAN");
  }
  return room;
}

async function assertTypeInventory(tx: Tx, roomTypeId: string, checkIn: ISODate, checkOut: ISODate, excludeReservationId?: string) {
  await lockRoomType(tx, roomTypeId);
  const a = await typeAvailability(roomTypeId, checkIn, checkOut, { tx, excludeReservationId });
  if (a.minAvailable < 1) {
    const full = a.perNight.find((n) => n.available < 1);
    throw new DomainError(`No rooms of this type are free on ${full?.date ?? checkIn}. Try another type or dates.`, "SOLD_OUT");
  }
}

async function postRoomNights(tx: Tx, reservationId: string, rate: number, nights: ISODate[], userId: string, roomNumber: string) {
  const settings = await getSettings(tx);
  const bps = roomTaxBps(rate, settings);
  if (!nights.length) return;
  await tx.charge.createMany({
    data: nights.map((d) => ({
      reservationId,
      type: "ROOM" as const,
      description: `Room ${roomNumber} — night of ${d}`,
      amount: rate,
      taxBps: bps,
      taxAmount: taxFor(rate, bps),
      serviceDate: fromISO(d),
      createdById: userId,
    })),
  });
}

export async function createReservation(user: SessionUser, raw: unknown) {
  const input = reservationInput.parse(raw);
  const settings = await getSettings();
  const t = hotelToday(settings.timezone);
  if (input.walkIn) {
    if (input.checkIn !== t) throw new DomainError("A walk-in arrives today — set the arrival date to today.", "VALIDATION");
    if (!input.roomId) throw new DomainError("Pick a clean room for the walk-in.", "VALIDATION");
  } else if (input.checkIn < t) {
    throw new DomainError("Arrival can't be in the past.", "VALIDATION");
  }

  return prisma.$transaction(
    async (tx) => {
      let roomTypeId = input.roomTypeId;
      let roomNumber = "";
      if (input.roomId) {
        const room = await assertRoomAssignable(tx, input.roomId, input.checkIn, input.checkOut, input.walkIn);
        roomTypeId = room.roomTypeId;
        roomNumber = room.number;
      }
      const type = await tx.roomType.findUniqueOrThrow({ where: { id: roomTypeId } });
      if (input.adults + input.children > type.capacity) {
        throw new DomainError(`${type.name} sleeps ${type.capacity}. Choose a larger room type.`, "CAPACITY");
      }
      await assertTypeInventory(tx, roomTypeId, input.checkIn, input.checkOut);

      let guestId = input.guestId;
      if (!guestId && input.guest) {
        const g = await tx.guest.create({ data: { ...input.guest, lastName: input.guest.lastName ?? "" } });
        guestId = g.id;
      }
      const rate = input.ratePaise ?? type.baseRate;
      let code = genCode();
      for (let i = 0; i < 5 && (await tx.reservation.findUnique({ where: { code } })); i++) code = genCode();

      const res = await tx.reservation.create({
        data: {
          code,
          guestId: guestId!,
          roomTypeId,
          roomId: input.roomId || null,
          checkIn: fromISO(input.checkIn),
          checkOut: fromISO(input.checkOut),
          adults: input.adults,
          children: input.children,
          rate,
          status: input.walkIn ? "CHECKED_IN" : input.status,
          source: input.walkIn ? "Walk-in" : input.source,
          isWalkIn: input.walkIn,
          arrivalTime: input.arrivalTime,
          notes: input.notes,
          checkedInAt: input.walkIn ? new Date() : null,
        },
      });
      if (input.walkIn) {
        await postRoomNights(tx, res.id, rate, nightsBetween(input.checkIn, input.checkOut), user.id, roomNumber);
      }
      await audit(tx, {
        userId: user.id,
        action: input.walkIn ? "WALK_IN" : "RESERVATION_CREATED",
        entityType: "Reservation",
        entityId: res.id,
        details: { code, checkIn: input.checkIn, checkOut: input.checkOut, room: roomNumber || null, rate },
      });
      return res;
    },
    { timeout: 15000 },
  );
}

const updateInput = z.object({
  roomId: z.string().nullable().optional(),
  checkIn: isoDate.optional(),
  checkOut: isoDate.optional(),
  adults: z.coerce.number().int().min(1).max(10).optional(),
  children: z.coerce.number().int().min(0).max(10).optional(),
  ratePaise: z.coerce.number().int().min(0).optional(),
  notes: z.string().max(2000).optional(),
  arrivalTime: z.string().max(10).optional(),
  source: z.string().max(40).optional(),
  reason: z.string().trim().max(300).optional(),
});

/**
 * Edit / move / extend a stay. Handles pre-arrival edits and in-house
 * room changes and extensions (posting or voiding room nights).
 */
export async function updateReservation(user: SessionUser, id: string, raw: unknown) {
  const input = updateInput.parse(raw);
  const settings = await getSettings();
  const t = hotelToday(settings.timezone);

  return prisma.$transaction(
    async (tx) => {
      const res = await tx.reservation.findUniqueOrThrow({ where: { id }, include: { room: true, roomType: true } });
      if (!ACTIVE_STATUSES.includes(res.status)) throw new DomainError(`This reservation is ${res.status.toLowerCase().replace("_", " ")} and can't be changed.`, "STATE");
      const oldIn = toISO(res.checkIn);
      const oldOut = toISO(res.checkOut);
      const inHouse = res.status === "CHECKED_IN";
      const newIn = input.checkIn ?? oldIn;
      const newOut = input.checkOut ?? oldOut;
      if (newOut <= newIn) throw new DomainError("Departure must be after arrival.", "VALIDATION");
      if (inHouse && newIn !== oldIn) throw new DomainError("The guest is already checked in, so the arrival date can't change.", "STATE");
      if (inHouse && newOut <= t && newOut < oldOut) throw new DomainError("To end an in-house stay early, use Check out.", "STATE");
      if (!inHouse && newIn < t && newIn !== oldIn) throw new DomainError("Arrival can't be moved into the past.", "VALIDATION");

      const roomChanged = input.roomId !== undefined && input.roomId !== res.roomId;
      if (inHouse && roomChanged && !input.roomId) throw new DomainError("An in-house guest must stay assigned to a room.", "STATE");
      const newRoomId = input.roomId !== undefined ? input.roomId : res.roomId;

      let newRoomTypeId = res.roomTypeId;
      let newRoomNumber = res.room?.number ?? "";
      if (newRoomId && (roomChanged || newIn !== oldIn || newOut !== oldOut)) {
        const checkFrom = inHouse && roomChanged ? t : newIn;
        const room = await assertRoomAssignable(tx, newRoomId, checkFrom, newOut, inHouse && roomChanged);
        newRoomTypeId = room.roomTypeId;
        newRoomNumber = room.number;
      }
      const type = await tx.roomType.findUniqueOrThrow({ where: { id: newRoomTypeId } });
      const adults = input.adults ?? res.adults;
      const children = input.children ?? res.children;
      if (adults + children > type.capacity) throw new DomainError(`${type.name} sleeps ${type.capacity}.`, "CAPACITY");
      if (newRoomTypeId !== res.roomTypeId || newIn < oldIn || newOut > oldOut) {
        await assertTypeInventory(tx, newRoomTypeId, newIn, newOut, res.id);
      }
      const rate = input.ratePaise ?? res.rate;

      const updated = await tx.reservation.update({
        where: { id },
        data: {
          roomId: newRoomId,
          roomTypeId: newRoomTypeId,
          checkIn: fromISO(newIn),
          checkOut: fromISO(newOut),
          adults,
          children,
          rate,
          notes: input.notes ?? undefined,
          arrivalTime: input.arrivalTime ?? undefined,
          source: input.source ?? undefined,
        },
      });

      if (inHouse) {
        if (newOut > oldOut) {
          await postRoomNights(tx, id, rate, nightsBetween(oldOut, newOut), user.id, newRoomNumber);
          await audit(tx, { userId: user.id, action: "STAY_EXTENDED", entityType: "Reservation", entityId: id, reason: input.reason, details: { from: oldOut, to: newOut } });
        } else if (newOut < oldOut) {
          await tx.charge.updateMany({ where: { reservationId: id, type: "ROOM", void: false, serviceDate: { gte: fromISO(newOut) } }, data: { void: true } });
          await audit(tx, { userId: user.id, action: "STAY_SHORTENED", entityType: "Reservation", entityId: id, reason: input.reason, details: { from: oldOut, to: newOut } });
        }
        if (roomChanged && res.roomId) {
          await tx.room.update({ where: { id: res.roomId }, data: { housekeepingStatus: "DIRTY" } });
          await tx.housekeepingTask.create({
            data: { roomId: res.roomId, reservationId: id, type: "Room change clean", priority: "HIGH", notes: `Guest moved to ${newRoomNumber}` },
          });
        }
      } else if (newIn !== oldIn || newOut !== oldOut) {
        await audit(tx, { userId: user.id, action: "DATES_CHANGED", entityType: "Reservation", entityId: id, reason: input.reason, details: { from: [oldIn, oldOut], to: [newIn, newOut] } });
      }
      if (roomChanged) {
        await audit(tx, {
          userId: user.id,
          action: res.roomId ? "ROOM_CHANGED" : "ROOM_ASSIGNED",
          entityType: "Reservation",
          entityId: id,
          reason: input.reason,
          details: { from: res.room?.number ?? null, to: newRoomNumber || null, inHouse },
        });
      }
      if (input.ratePaise !== undefined && input.ratePaise !== res.rate) {
        await audit(tx, { userId: user.id, action: "RATE_CHANGED", entityType: "Reservation", entityId: id, reason: input.reason, details: { from: res.rate, to: input.ratePaise } });
      }
      return updated;
    },
    { timeout: 15000 },
  );
}

export async function setReservationStatus(user: SessionUser, id: string, action: "confirm" | "cancel" | "noshow", reason?: string) {
  const settings = await getSettings();
  const t = hotelToday(settings.timezone);
  return prisma.$transaction(async (tx) => {
    const res = await tx.reservation.findUniqueOrThrow({ where: { id } });
    if (action === "confirm") {
      if (res.status !== "TENTATIVE") throw new DomainError("Only tentative reservations can be confirmed.", "STATE");
      await tx.reservation.update({ where: { id }, data: { status: "CONFIRMED" } });
      await audit(tx, { userId: user.id, action: "RESERVATION_CONFIRMED", entityType: "Reservation", entityId: id });
      return;
    }
    if (!reason || reason.trim().length < 3) throw new DomainError("Give a short reason.", "VALIDATION");
    if (res.status !== "TENTATIVE" && res.status !== "CONFIRMED") throw new DomainError("Only reservations that haven't arrived can be cancelled or marked no-show.", "STATE");
    if (action === "noshow" && toISO(res.checkIn) > t) throw new DomainError("A reservation can only be marked no-show on or after its arrival date.", "STATE");
    await tx.reservation.update({
      where: { id },
      data: { status: action === "cancel" ? "CANCELLED" : "NO_SHOW", cancelledAt: new Date(), cancelReason: reason.trim() },
    });
    await audit(tx, { userId: user.id, action: action === "cancel" ? "RESERVATION_CANCELLED" : "NO_SHOW", entityType: "Reservation", entityId: id, reason: reason.trim() });
  });
}

const checkInInput = z.object({
  roomId: z.string().min(1, "assign a room"),
  idType: z.string().trim().min(2, "is required"),
  idNumber: z.string().trim().min(3, "is required"),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{6,18}$/, "must be a valid phone number"),
  email: z.string().trim().email().optional().or(z.literal("").transform(() => undefined)),
});

export async function checkIn(user: SessionUser, id: string, raw: unknown) {
  const input = checkInInput.parse(raw);
  const settings = await getSettings();
  const t = hotelToday(settings.timezone);
  return prisma.$transaction(
    async (tx) => {
      const res = await tx.reservation.findUniqueOrThrow({ where: { id }, include: { room: true } });
      if (res.status !== "CONFIRMED") {
        throw new DomainError(res.status === "TENTATIVE" ? "Confirm the reservation before check-in." : `Can't check in a reservation that is ${res.status.toLowerCase().replace("_", " ")}.`, "STATE");
      }
      const ci = toISO(res.checkIn);
      const co = toISO(res.checkOut);
      if (ci > t) throw new DomainError(`Arrival is ${ci}. Change the dates to check in early.`, "STATE");
      if (co <= t) throw new DomainError("The stay has already ended. Extend the departure date first.", "STATE");
      const room = await assertRoomAssignable(tx, input.roomId, t, co, true);
      await tx.guest.update({ where: { id: res.guestId }, data: { idType: input.idType, idNumber: input.idNumber, phone: input.phone, email: input.email } });
      // Late arrival: only bill from today; the earlier nights were not used.
      const from = ci < t ? t : ci;
      await tx.reservation.update({
        where: { id },
        data: { roomId: room.id, roomTypeId: room.roomTypeId, status: "CHECKED_IN", checkedInAt: new Date(), checkIn: fromISO(from) },
      });
      await postRoomNights(tx, id, res.rate, nightsBetween(from, co), user.id, room.number);
      if (res.roomId && res.roomId !== room.id) {
        await audit(tx, { userId: user.id, action: "ROOM_CHANGED", entityType: "Reservation", entityId: id, details: { from: res.room?.number ?? null, to: room.number, atCheckIn: true } });
      }
      await audit(tx, { userId: user.id, action: "CHECKED_IN", entityType: "Reservation", entityId: id, details: { room: room.number } });
    },
    { timeout: 15000 },
  );
}

// ---------------------------------------------------------------- folio

const chargeInput = z.object({
  type: z.enum(["ADDON", "DISCOUNT"]),
  description: z.string().trim().min(2, "is required").max(120),
  amountPaise: z.coerce.number().int().positive("must be more than zero"),
  taxBps: z.coerce.number().int().min(0).max(5000).optional(),
});

export async function addCharge(user: SessionUser, reservationId: string, raw: unknown) {
  const input = chargeInput.parse(raw);
  const settings = await getSettings();
  return prisma.$transaction(async (tx) => {
    const res = await tx.reservation.findUniqueOrThrow({ where: { id: reservationId } });
    if (res.status === "CANCELLED" || res.status === "NO_SHOW") throw new DomainError("This reservation is closed.", "STATE");
    if (res.status === "CHECKED_OUT" && user.role !== "ADMIN") throw new DomainError("The guest has checked out. Ask a manager to adjust the folio.", "STATE");
    const bps = input.taxBps ?? (input.type === "DISCOUNT" ? roomTaxBps(res.rate, settings) : settings.addonTaxBps);
    const amount = input.type === "DISCOUNT" ? -input.amountPaise : input.amountPaise;
    const c = await tx.charge.create({
      data: {
        reservationId,
        type: input.type,
        description: input.description,
        amount,
        taxBps: bps,
        taxAmount: taxFor(amount, bps),
        serviceDate: fromISO(hotelToday(settings.timezone)),
        createdById: user.id,
      },
    });
    if (input.type === "DISCOUNT") {
      await audit(tx, { userId: user.id, action: "DISCOUNT_APPLIED", entityType: "Reservation", entityId: reservationId, details: { amount, description: input.description } });
    }
    return c;
  });
}

export async function voidCharge(user: SessionUser, chargeId: string, reason: string) {
  if (!reason || reason.trim().length < 3) throw new DomainError("Give a reason for voiding.", "VALIDATION");
  return prisma.$transaction(async (tx) => {
    const c = await tx.charge.findUniqueOrThrow({ where: { id: chargeId } });
    if (c.void) throw new DomainError("Already void.", "STATE");
    await tx.charge.update({ where: { id: chargeId }, data: { void: true } });
    await audit(tx, { userId: user.id, action: "CHARGE_VOIDED", entityType: "Reservation", entityId: c.reservationId, reason, details: { description: c.description, amount: c.amount } });
  });
}

export async function folioFor(reservationId: string, tx: Tx | typeof prisma = prisma) {
  const res = await tx.reservation.findUniqueOrThrow({
    where: { id: reservationId },
    include: { charges: { orderBy: [{ serviceDate: "asc" }, { createdAt: "asc" }] }, payments: { orderBy: { createdAt: "asc" } } },
  });
  const settings = await getSettings(tx);
  let projected = 0;
  if (res.status === "CONFIRMED" || res.status === "TENTATIVE") {
    projected = quoteStay(toISO(res.checkIn), toISO(res.checkOut), res.rate, settings).total;
  }
  return { reservation: res, summary: summarizeFolio(res.charges, res.payments, projected) };
}

const REF_REQUIRED: PaymentMethod[] = ["UPI", "BANK_TRANSFER", "CARD_TERMINAL"];

const paymentInput = z.object({
  method: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CARD_TERMINAL"]),
  amountPaise: z.coerce.number().int().positive("must be more than zero"),
  reference: z.string().trim().max(80).optional(),
  note: z.string().trim().max(200).optional(),
});

export async function recordPayment(user: SessionUser, reservationId: string, raw: unknown) {
  const input = paymentInput.parse(raw);
  if (REF_REQUIRED.includes(input.method) && !input.reference) {
    throw new DomainError("Enter the transaction reference (UPI ref, bank UTR or terminal slip number).", "VALIDATION");
  }
  if (input.reference && /\b\d{13,19}\b/.test(input.reference.replace(/[\s-]/g, ""))) {
    throw new DomainError("That looks like a card number. Store only the terminal slip or approval reference.", "VALIDATION");
  }
  return prisma.$transaction(async (tx) => {
    // Lock the reservation row so two clerks can't overpay concurrently.
    await tx.$executeRaw`SELECT 1 FROM "Reservation" WHERE id = ${reservationId} FOR UPDATE`;
    const { reservation, summary } = await folioFor(reservationId, tx);
    if (reservation.status === "CANCELLED" || reservation.status === "NO_SHOW") throw new DomainError("This reservation is closed.", "STATE");
    const due = summary.projectedBalance;
    if (input.amountPaise > due) {
      throw new DomainError(due <= 0 ? "Nothing is due on this folio." : `That's more than the ${formatMoney(due)} due.`, "OVERPAY");
    }
    return tx.payment.create({
      data: { reservationId, kind: "PAYMENT", method: input.method, amount: input.amountPaise, reference: input.reference, note: input.note, receivedById: user.id },
    });
  });
}

export async function refundPayment(user: SessionUser, reservationId: string, raw: unknown) {
  const input = paymentInput.extend({ reason: z.string().trim().min(3, "is required") }).parse(raw);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Reservation" WHERE id = ${reservationId} FOR UPDATE`;
    const { summary } = await folioFor(reservationId, tx);
    const refundable = summary.paid - summary.refunded;
    if (input.amountPaise > refundable) throw new DomainError(`At most ${formatMoney(refundable)} can be refunded.`, "OVERPAY");
    const p = await tx.payment.create({
      data: { reservationId, kind: "REFUND", method: input.method, amount: input.amountPaise, reference: input.reference, note: input.reason, receivedById: user.id },
    });
    await audit(tx, { userId: user.id, action: "REFUND", entityType: "Reservation", entityId: reservationId, reason: input.reason, details: { amount: input.amountPaise, method: input.method } });
    return p;
  });
}

// ---------------------------------------------------------------- checkout

const checkoutInput = z.object({
  override: z
    .object({
      reason: z.string().trim().min(5, "Give the manager's reason (5+ characters)"),
      managerEmail: z.string().trim().optional(),
      managerPassword: z.string().optional(),
    })
    .optional(),
});

async function nextInvoiceNumber(tx: Tx) {
  const s = await tx.hotelSettings.update({ where: { id: 1 }, data: { invoiceCounter: { increment: 1 } } });
  return `${s.invoicePrefix}-${s.invoiceCounter}`;
}

export async function checkOut(user: SessionUser, id: string, raw: unknown) {
  const input = checkoutInput.parse(raw ?? {});
  const settings = await getSettings();
  const t = hotelToday(settings.timezone);

  // Manager authorisation is verified before the transaction.
  let approver: { id: string; name: string } | null = null;
  if (input.override) {
    if (user.role === "ADMIN") approver = { id: user.id, name: user.name };
    else {
      const m = input.override.managerEmail && input.override.managerPassword ? await verifyCredentials(input.override.managerEmail, input.override.managerPassword) : null;
      if (!m || m.role !== "ADMIN") throw new DomainError("Manager authorisation failed. A manager must enter their own email and password.", "OVERRIDE");
      approver = { id: m.id, name: m.name };
    }
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "Reservation" WHERE id = ${id} FOR UPDATE`;
      const res = await tx.reservation.findUniqueOrThrow({ where: { id }, include: { room: true } });
      if (res.status !== "CHECKED_IN") throw new DomainError("Only in-house guests can be checked out.", "STATE");
      if (!res.roomId || !res.room) throw new DomainError("No room is assigned.", "STATE");
      const ci = toISO(res.checkIn);
      const co = toISO(res.checkOut);
      let newOut = co;
      if (t < co) {
        // Early departure: release unused nights (keep at least one night).
        newOut = t > ci ? t : addDays(ci, 1);
        await tx.charge.updateMany({ where: { reservationId: id, type: "ROOM", void: false, serviceDate: { gte: fromISO(newOut) } }, data: { void: true } });
      }
      const { summary } = await folioFor(id, tx);
      if (summary.balance !== 0) {
        if (!approver) {
          throw new DomainError(
            summary.balance > 0
              ? `Balance of ${formatMoney(summary.balance)} is still due. Collect it, or get a manager to authorise leaving it open.`
              : `The guest is in credit by ${formatMoney(-summary.balance)}. Refund it, or get a manager to authorise.`,
            "BALANCE_DUE",
          );
        }
        await audit(tx, {
          userId: approver.id,
          action: "MANAGER_OVERRIDE",
          entityType: "Reservation",
          entityId: id,
          reason: input.override!.reason,
          details: { kind: "CHECKOUT_WITH_BALANCE", balance: summary.balance, requestedBy: user.name, approvedBy: approver.name },
        });
      }
      const invoiceNumber = res.invoiceNumber ?? (await nextInvoiceNumber(tx));
      await tx.reservation.update({
        where: { id },
        data: {
          status: "CHECKED_OUT",
          checkedOutAt: new Date(),
          checkOut: fromISO(newOut),
          invoiceNumber,
          balanceOverride: approver ? input.override!.reason : null,
        },
      });
      await tx.room.update({ where: { id: res.roomId }, data: { housekeepingStatus: "DIRTY" } });
      const arrivingToday = await tx.reservation.findFirst({
        where: { roomId: res.roomId, status: { in: ["CONFIRMED", "TENTATIVE"] }, checkIn: fromISO(t) },
      });
      const priority: TaskPriority = arrivingToday ? "URGENT" : "NORMAL";
      await tx.housekeepingTask.create({
        data: { roomId: res.roomId, reservationId: id, type: "Checkout clean", priority, notes: arrivingToday ? "Arrival expected today" : "" },
      });
      await audit(tx, { userId: user.id, action: "CHECKED_OUT", entityType: "Reservation", entityId: id, details: { room: res.room.number, early: newOut !== co } });
      return { invoiceNumber, balance: summary.balance };
    },
    { timeout: 15000 },
  );
}

// ---------------------------------------------------------------- housekeeping & rooms

export async function updateTask(user: SessionUser, taskId: string, action: "start" | "clean" | "reopen") {
  return prisma.$transaction(async (tx) => {
    const task = await tx.housekeepingTask.findUniqueOrThrow({ where: { id: taskId }, include: { room: true } });
    if (action === "start") {
      if (task.status === "DONE") throw new DomainError("This task is already done.", "STATE");
      await tx.housekeepingTask.update({ where: { id: taskId }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
      await tx.room.update({ where: { id: task.roomId }, data: { housekeepingStatus: "IN_PROGRESS" } });
    } else if (action === "clean") {
      await tx.housekeepingTask.update({ where: { id: taskId }, data: { status: "DONE", completedAt: new Date(), startedAt: task.startedAt ?? new Date() } });
      await tx.room.update({ where: { id: task.roomId }, data: { housekeepingStatus: "CLEAN" } });
      await audit(tx, { userId: user.id, action: "ROOM_CLEANED", entityType: "Room", entityId: task.roomId, details: { room: task.room.number } });
    } else {
      await tx.housekeepingTask.update({ where: { id: taskId }, data: { status: "PENDING", completedAt: null } });
      await tx.room.update({ where: { id: task.roomId }, data: { housekeepingStatus: "DIRTY" } });
    }
  });
}

export async function setRoomHousekeeping(user: SessionUser, roomId: string, status: "CLEAN" | "DIRTY" | "INSPECTED") {
  return prisma.$transaction(async (tx) => {
    const room = await tx.room.update({ where: { id: roomId }, data: { housekeepingStatus: status } });
    if (status === "DIRTY") {
      const open = await tx.housekeepingTask.findFirst({ where: { roomId, status: { not: "DONE" } } });
      if (!open) await tx.housekeepingTask.create({ data: { roomId, type: "Clean requested", priority: "NORMAL" } });
    } else {
      await tx.housekeepingTask.updateMany({ where: { roomId, status: { not: "DONE" } }, data: { status: "DONE", completedAt: new Date() } });
    }
    await audit(tx, { userId: user.id, action: `ROOM_${status}`, entityType: "Room", entityId: roomId, details: { room: room.number } });
  });
}

const blockInput = z
  .object({ roomId: z.string().min(1), startDate: isoDate, endDate: isoDate, reason: z.string().trim().min(3, "is required").max(120) })
  .refine((v) => v.endDate > v.startDate, { message: "End must be after start", path: ["endDate"] });

export async function createMaintenanceBlock(user: SessionUser, raw: unknown) {
  const input = blockInput.parse(raw);
  return prisma.$transaction(async (tx) => {
    const b = await tx.maintenanceBlock.create({
      data: { roomId: input.roomId, startDate: fromISO(input.startDate), endDate: fromISO(input.endDate), reason: input.reason },
    });
    await audit(tx, { userId: user.id, action: "MAINTENANCE_BLOCK", entityType: "Room", entityId: input.roomId, reason: input.reason, details: { start: input.startDate, end: input.endDate } });
    return b;
  });
}

export async function endMaintenanceBlock(user: SessionUser, blockId: string) {
  return prisma.$transaction(async (tx) => {
    const b = await tx.maintenanceBlock.update({ where: { id: blockId }, data: { active: false } });
    await audit(tx, { userId: user.id, action: "MAINTENANCE_CLEARED", entityType: "Room", entityId: b.roomId });
  });
}
