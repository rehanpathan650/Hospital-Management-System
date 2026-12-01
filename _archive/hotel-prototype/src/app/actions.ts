"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { createSession, destroySession, requireCap, verifyCredentials } from "@/lib/auth";
import { toActionError, type ActionResult, DomainError } from "@/lib/errors";
import { can, homeFor, type Capability } from "@/lib/permissions";
import { reservationDetail } from "@/lib/queries";
import * as svc from "@/lib/services";
import { roomAvailability } from "@/lib/inventory";
import { isISODate } from "@/lib/dates";
import { percentToBps, parseRupees } from "@/lib/money";
import { audit } from "@/lib/audit";

async function run<T>(cap: Capability, fn: (user: Awaited<ReturnType<typeof requireCap>>) => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const user = await requireCap(cap);
    const data = await fn(user);
    revalidatePath("/", "layout");
    return { ok: true, data, message };
  } catch (e) {
    return toActionError(e);
  }
}

// ------------------------------------------------------------- auth

export async function loginAction(_prev: { error?: string } | undefined, form: FormData): Promise<{ error?: string }> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const user = await verifyCredentials(email, password);
  if (!user) return { error: "That email and password don't match an active account." };
  await createSession(user.id);
  redirect(homeFor(user.role));
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

// ------------------------------------------------------------- reservations

export async function quoteAction(input: { roomTypeId: string; checkIn: string; checkOut: string; ratePaise?: number; excludeReservationId?: string }) {
  return run("reservation.view", () => svc.quote(input));
}

export async function roomAvailabilityAction(checkIn: string, checkOut: string, excludeReservationId?: string) {
  return run("reservation.view", async () => {
    if (!isISODate(checkIn) || !isISODate(checkOut) || checkOut <= checkIn) throw new DomainError("Choose valid dates.", "VALIDATION");
    return roomAvailability(checkIn, checkOut, { excludeReservationId });
  });
}

export async function reservationPanelAction(id: string) {
  try {
    const user = await requireCap("reservation.view");
    const d = await reservationDetail(id, { includeBilling: can(user.role, "billing.view") });
    if (!d) return { ok: false as const, error: "Reservation not found." };
    return { ok: true as const, data: { detail: d, isManager: user.role === "ADMIN" } };
  } catch (e) {
    return toActionError(e);
  }
}

export async function createReservationAction(input: unknown) {
  return run("reservation.manage", async (u) => {
    const r = await svc.createReservation(u, input);
    return { id: r.id, code: r.code, status: r.status };
  }, "Reservation saved");
}

export async function updateReservationAction(id: string, input: unknown) {
  return run("reservation.manage", async (u) => {
    await svc.updateReservation(u, id, input);
    return null;
  }, "Reservation updated");
}

export async function reservationStatusAction(id: string, action: "confirm" | "cancel" | "noshow", reason?: string) {
  return run("reservation.manage", async (u) => {
    await svc.setReservationStatus(u, id, action, reason);
    return null;
  });
}

export async function checkInAction(id: string, input: unknown) {
  return run("frontdesk.operate", async (u) => {
    await svc.checkIn(u, id, input);
    return null;
  }, "Checked in");
}

export async function checkOutAction(id: string, input: unknown) {
  return run("frontdesk.operate", (u) => svc.checkOut(u, id, input), "Checked out — room sent to housekeeping");
}

export async function addChargeAction(id: string, input: { type: "ADDON" | "DISCOUNT"; description: string; amount: string }) {
  return run(input.type === "DISCOUNT" ? "billing.discount" : "billing.charge", async (u) => {
    const amountPaise = parseRupees(input.amount);
    if (amountPaise === null || amountPaise <= 0) throw new DomainError("Enter an amount like 1250 or 1250.50.", "VALIDATION");
    await svc.addCharge(u, id, { type: input.type, description: input.description, amountPaise });
    return null;
  }, input.type === "DISCOUNT" ? "Discount applied" : "Charge posted");
}

export async function voidChargeAction(chargeId: string, reason: string) {
  return run("billing.override", async (u) => {
    await svc.voidCharge(u, chargeId, reason);
    return null;
  }, "Charge voided");
}

export async function paymentAction(id: string, input: { method: string; amount: string; reference?: string; note?: string }) {
  return run("billing.payment", async (u) => {
    const amountPaise = parseRupees(input.amount);
    if (amountPaise === null || amountPaise <= 0) throw new DomainError("Enter an amount like 1250 or 1250.50.", "VALIDATION");
    await svc.recordPayment(u, id, { ...input, amountPaise, reference: input.reference || undefined, note: input.note || undefined });
    return null;
  }, "Payment recorded");
}

export async function refundAction(id: string, input: { method: string; amount: string; reference?: string; reason: string }) {
  return run("billing.refund", async (u) => {
    const amountPaise = parseRupees(input.amount);
    if (amountPaise === null || amountPaise <= 0) throw new DomainError("Enter an amount like 1250 or 1250.50.", "VALIDATION");
    await svc.refundPayment(u, id, { ...input, amountPaise, reference: input.reference || undefined });
    return null;
  }, "Refund recorded");
}

// ------------------------------------------------------------- guests

export async function saveGuestAction(guestId: string | null, input: unknown) {
  return run("guest.manage", async (u) => {
    const g = await svc.upsertGuest(u, guestId, input);
    return { id: g.id };
  }, "Guest saved");
}

export async function searchGuestsAction(q: string) {
  return run("guest.view", async () => {
    const term = q.trim();
    if (term.length < 2) return [];
    return prisma.guest.findMany({
      where: {
        OR: [
          { firstName: { contains: term, mode: "insensitive" } },
          { lastName: { contains: term, mode: "insensitive" } },
          { phone: { contains: term.replace(/\s/g, "") } },
          { email: { contains: term, mode: "insensitive" } },
          { reservations: { some: { code: { equals: term.toUpperCase() } } } },
        ],
      },
      take: 8,
      orderBy: { lastName: "asc" },
      select: { id: true, firstName: true, lastName: true, phone: true, email: true, vip: true },
    });
  });
}

// ------------------------------------------------------------- housekeeping & rooms

export async function taskAction(taskId: string, action: "start" | "clean" | "reopen") {
  return run("housekeeping.update", async (u) => {
    await svc.updateTask(u, taskId, action);
    return null;
  }, action === "clean" ? "Marked clean" : action === "start" ? "Cleaning started" : "Task reopened");
}

export async function roomStatusAction(roomId: string, status: "CLEAN" | "DIRTY" | "INSPECTED") {
  return run("housekeeping.update", async (u) => {
    await svc.setRoomHousekeeping(u, roomId, status);
    return null;
  }, "Room status updated");
}

export async function maintenanceAction(input: { roomId: string; startDate: string; endDate: string; reason: string }) {
  return run("maintenance.manage", async (u) => {
    await svc.createMaintenanceBlock(u, input);
    return null;
  }, "Room blocked for maintenance");
}

export async function endMaintenanceAction(blockId: string) {
  return run("maintenance.manage", async (u) => {
    await svc.endMaintenanceBlock(u, blockId);
    return null;
  }, "Maintenance block cleared");
}

const roomTypeSchema = z.object({
  code: z.string().trim().min(2).max(8).toUpperCase(),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).default(""),
  capacity: z.coerce.number().int().min(1).max(10),
  baseRate: z.string(),
  amenities: z.string().default(""),
});

export async function saveRoomTypeAction(id: string | null, input: unknown) {
  return run("rooms.manage", async (u) => {
    const v = roomTypeSchema.parse(input);
    const baseRate = parseRupees(v.baseRate);
    if (baseRate === null) throw new DomainError("Enter a nightly rate like 4500.", "VALIDATION");
    const data = { code: v.code, name: v.name, description: v.description, capacity: v.capacity, baseRate, amenities: v.amenities.split(",").map((a) => a.trim()).filter(Boolean) };
    const t = id ? await prisma.roomType.update({ where: { id }, data }) : await prisma.roomType.create({ data });
    await audit(prisma, { userId: u.id, action: id ? "ROOM_TYPE_UPDATED" : "ROOM_TYPE_CREATED", entityType: "RoomType", entityId: t.id, details: data });
    return null;
  }, "Room type saved");
}

const roomSchema = z.object({
  number: z.string().trim().min(1).max(8),
  floor: z.coerce.number().int().min(0).max(99),
  roomTypeId: z.string().min(1),
  notes: z.string().trim().max(300).default(""),
  active: z.boolean().default(true),
});

export async function saveRoomAction(id: string | null, input: unknown) {
  return run("rooms.manage", async (u) => {
    const v = roomSchema.parse(input);
    const r = id ? await prisma.room.update({ where: { id }, data: v }) : await prisma.room.create({ data: v });
    await audit(prisma, { userId: u.id, action: id ? "ROOM_UPDATED" : "ROOM_CREATED", entityType: "Room", entityId: r.id, details: v });
    return null;
  }, "Room saved");
}

// ------------------------------------------------------------- settings & users

export async function saveSettingsAction(input: Record<string, string>) {
  return run("settings.manage", async (u) => {
    const low = percentToBps(input.roomTaxLow ?? "");
    const high = percentToBps(input.roomTaxHigh ?? "");
    const addon = percentToBps(input.addonTax ?? "");
    const threshold = parseRupees(input.roomTaxThreshold ?? "");
    if (low === null || high === null || addon === null || threshold === null) throw new DomainError("Check the tax rates and threshold.", "VALIDATION");
    const data = {
      name: z.string().trim().min(2).parse(input.name),
      address: input.address ?? "",
      phone: input.phone ?? "",
      email: input.email ?? "",
      gstin: input.gstin ?? "",
      checkInTime: input.checkInTime || "14:00",
      checkOutTime: input.checkOutTime || "11:00",
      timezone: input.timezone || "Asia/Kolkata",
      currency: input.currency || "INR",
      roomTaxLowBps: low,
      roomTaxHighBps: high,
      roomTaxThreshold: threshold,
      addonTaxBps: addon,
      invoicePrefix: (input.invoicePrefix || "BH").slice(0, 6),
    };
    try {
      new Intl.DateTimeFormat("en", { timeZone: data.timezone });
    } catch {
      throw new DomainError("Unknown time zone.", "VALIDATION");
    }
    await prisma.hotelSettings.update({ where: { id: 1 }, data });
    await audit(prisma, { userId: u.id, action: "SETTINGS_UPDATED", entityType: "HotelSettings", entityId: "1", details: data });
    return null;
  }, "Settings saved");
}

export async function saveUserAction(id: string | null, input: { name: string; email: string; role: Role; password?: string; active: boolean }) {
  return run("users.manage", async (u) => {
    const v = z
      .object({ name: z.string().trim().min(2), email: z.string().trim().toLowerCase().email(), role: z.enum(["ADMIN", "FRONT_DESK", "HOUSEKEEPING"]), password: z.string().optional(), active: z.boolean() })
      .parse(input);
    if (!id && (!v.password || v.password.length < 8)) throw new DomainError("New users need a password of at least 8 characters.", "VALIDATION");
    if (v.password && v.password.length < 8) throw new DomainError("Passwords need at least 8 characters.", "VALIDATION");
    if (id === u.id && (!v.active || v.role !== "ADMIN")) throw new DomainError("You can't remove your own manager access.", "VALIDATION");
    const data = { name: v.name, email: v.email, role: v.role, active: v.active, ...(v.password ? { passwordHash: await bcrypt.hash(v.password, 10) } : {}) };
    const saved = id
      ? await prisma.user.update({ where: { id }, data })
      : await prisma.user.create({ data: { ...data, passwordHash: data.passwordHash! } });
    if (id && !v.active) await prisma.session.deleteMany({ where: { userId: id } });
    await audit(prisma, { userId: u.id, action: id ? "USER_UPDATED" : "USER_CREATED", entityType: "User", entityId: saved.id, details: { email: v.email, role: v.role, active: v.active } });
    return null;
  }, "User saved");
}
