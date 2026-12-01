"use server";

import { revalidatePath } from "next/cache";
import { generatePassword, passwordProblem } from "@/lib/passwords";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Prisma, Role } from "@prisma/client";
import { prisma, currentHospitalId } from "@/lib/db";
import { createSession, destroySession, getCurrentUser, requireCap, revokeSessions, verifyCredentials, type SessionUser } from "@/lib/auth";
import { clearFailures, LIMITS, lockedFor, recordFailure, throttleKeys } from "@/lib/throttle";
import { toActionError, type ActionResult, DomainError } from "@/lib/errors";
import { can, homeFor, type Capability } from "@/lib/permissions";
import { isISODate, toISO } from "@/lib/dates";
import { parseRupees } from "@/lib/money";
import { audit } from "@/lib/audit";
import { tenant } from "@/lib/tenant";
import * as hms from "@/lib/hms";

async function run<T>(cap: Capability, fn: (user: SessionUser) => Promise<T>, message?: string, opts?: { read?: boolean }): Promise<ActionResult<T>> {
  try {
    const user = await requireCap(cap, "action");
    const data = await fn(user);
    // Reads (search, slot lookups) must not invalidate every cached page.
    if (!opts?.read) revalidatePath("/", "layout");
    return { ok: true, data, message };
  } catch (e) {
    return toActionError(e);
  }
}
const money = (s: string) => {
  const p = parseRupees(s);
  if (p === null || p <= 0) throw new DomainError("Enter an amount like 500 or 499.50.", "VALIDATION");
  return p;
};

// ─────────────────────────────── auth
export type LoginState = { error?: string; code?: "MISSING" | "INVALID" | "NETWORK" | "LOCKED"; email?: string } | undefined;

/** Client IP for throttling — only trusted when the app runs behind a proxy that sets it (TRUST_PROXY=1). */
async function clientIp() {
  if (process.env.TRUST_PROXY !== "1") return null;
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "Enter your email and password.", code: "MISSING", email };
  const keys = throttleKeys(email, await clientIp());
  const locked = await lockedFor([keys.account, ...(keys.ip ? [keys.ip] : [])]);
  // Same message whether or not the account exists.
  if (locked > 0) {
    await audit(prisma, { userId: null, action: "LOGIN_THROTTLED", entityType: "Auth", entityId: keys.account, outcome: "denied" });
    return { error: `Too many sign-in attempts. Try again in ${Math.ceil(locked / 60000)} minute${locked > 60000 ? "s" : ""}.`, code: "LOCKED", email };
  }
  const user = await verifyCredentials(email, password);
  if (!user) {
    await recordFailure(keys.account, LIMITS.perAccount);
    if (keys.ip) await recordFailure(keys.ip, LIMITS.perIp);
    await audit(prisma, { userId: null, action: "LOGIN_FAILED", entityType: "Auth", entityId: keys.account, outcome: "failed" });
    return { error: "That email and password don't match an active staff account.", code: "INVALID", email };
  }
  await clearFailures(keys.account);
  await tenant.platform(() => prisma.auditLog.create({ data: { userId: user.id, hospitalId: user.hospitalId, action: "LOGIN_SUCCEEDED", entityType: "User", entityId: user.id } }));
  await createSession(user.id);
  redirect(user.mustChangePassword ? "/change-password" : homeFor(user.role));
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

// ─────────────────────────────── patients
export async function searchPatientsAction(q: string) {
  return run("patient.search", async (u) => {
    // Lab and pharmacy staff identify patients by name + MRN only (no phone or date of birth).
    const full = can(u.role, "patient.demographics");
    const term = q.trim().slice(0, 80);
    if (term.length < 2) return [];
    const digits = term.replace(/\D/g, "");
    const rows = await prisma.patient.findMany({
      where: {
        OR: [
          { mrn: { contains: term.toUpperCase() } },
          { firstName: { contains: term, mode: "insensitive" } },
          { lastName: { contains: term, mode: "insensitive" } },
          { id: { in: await hms.patientIdsByPhone(digits) } },
        ],
      },
      take: 8,
      orderBy: { lastName: "asc" },
    });
    return rows.map((p) => ({ id: p.id, mrn: p.mrn, name: `${p.firstName} ${p.lastName}`.trim(), dob: full ? toISO(p.dob) : "", sex: p.sex, phone: full ? p.phone : "", allergies: p.allergies }));
  }, undefined, { read: true });
}

export async function registerPatientAction(input: unknown, confirmNotDuplicate = false) {
  return run("patient.register", async (u) => {
    const p = await hms.registerPatient(u, input, { confirmNotDuplicate });
    return { id: p.id, mrn: p.mrn, name: `${p.firstName} ${p.lastName}`.trim() };
  }, "Patient registered");
}

export async function updatePatientAction(id: string, input: unknown) {
  return run("patient.register", async (u) => { await hms.updatePatient(u, id, input); return null; }, "Patient details saved");
}

// ─────────────────────────────── OPD
export async function slotsAction(doctorId: string, date: string) {
  return run("opd.queue", async () => {
    if (!isISODate(date)) throw new DomainError("Choose a date.", "VALIDATION");
    return hms.slotsFor(doctorId, date);
  }, undefined, { read: true });
}
export async function bookAction(input: unknown) {
  return run("opd.manage", async (u) => { const a = await hms.bookAppointment(u, input); return { id: a.id, token: a.token }; }, "Appointment booked");
}
export async function walkInAction(input: unknown) {
  return run("opd.manage", async (u) => { const a = await hms.addWalkIn(u, input); return { id: a.id, token: a.token }; }, "Walk-in added and checked in");
}
export async function checkInAction(id: string) {
  return run("opd.manage", async (u) => { await hms.checkIn(u, id); return null; }, "Checked in");
}
export async function rescheduleAction(id: string, input: unknown) {
  return run("opd.manage", async (u) => { await hms.reschedule(u, id, input); return null; }, "Appointment rescheduled");
}
export async function cancelAppointmentAction(id: string, kind: "cancel" | "noshow", reason: string) {
  return run("opd.manage", async (u) => { await hms.cancelOrNoShow(u, id, kind, reason); return null; }, kind === "cancel" ? "Appointment cancelled" : "Marked as no-show");
}
export async function startConsultationAction(id: string) {
  return run("opd.consult", async (u) => { const e = await hms.startConsultation(u, id); return { encounterId: e.id, patientId: e.patientId }; });
}

// ─────────────────────────────── clinical
export async function vitalsAction(encounterId: string, input: unknown) {
  return run("vitals.record", async (u) => { await hms.recordVitals(u, encounterId, input); return null; }, "Vitals recorded");
}
export async function saveNoteAction(encounterId: string, input: unknown) {
  return run("notes.write", async (u) => { const n = await hms.saveNoteDraft(u, encounterId, input); return { updatedAt: n.updatedAt.toISOString() }; });
}
export async function signNoteAction(encounterId: string, input: unknown) {
  return run("notes.write", async (u) => { await hms.signNote(u, encounterId, input); return null; }, "Note signed");
}
export async function amendNoteAction(encounterId: string, input: unknown) {
  return run("notes.write", async (u) => { await hms.amendNote(u, encounterId, input); return null; }, "Amendment recorded");
}
export async function prescribeAction(encounterId: string, input: unknown) {
  return run("rx.write", async (u) => { await hms.authorizePrescription(u, encounterId, input); return null; }, "Prescription authorised and sent to pharmacy");
}
export async function cancelRxAction(rxId: string) {
  return run("rx.write", async (u) => { await hms.cancelPrescription(u, rxId); return null; }, "Prescription cancelled");
}
export async function orderLabAction(encounterId: string, input: unknown) {
  return run("lab.order", async (u) => { await hms.orderLab(u, encounterId, input); return null; }, "Lab tests ordered");
}
export async function completeEncounterAction(encounterId: string, input: unknown) {
  return run("notes.write", async (u) => { await hms.completeEncounter(u, encounterId, input); return null; }, "Visit completed");
}

// ─────────────────────────────── lab & pharmacy
export async function labAction(orderId: string, step: "collect" | "process" | "result" | "verify", input?: unknown) {
  const cap: Capability = step === "verify" ? "lab.verify" : "lab.process";
  const msg = { collect: "Sample collected", process: "Processing started", result: "Result saved", verify: "Result verified and published to the chart" }[step];
  return run(cap, async (u) => { await hms.labAdvance(u, orderId, step, input); return null; }, msg);
}
export async function dispenseAction(rxId: string, requestKey?: string) {
  return run("pharmacy.dispense", async (u) => { await hms.dispense(u, rxId, requestKey); return null; }, "Dispensed and billed");
}
export async function receiveStockAction(input: unknown) {
  return run("pharmacy.stock", async (u) => { await hms.receiveStock(u, input); return null; }, "Stock received");
}

// ─────────────────────────────── billing
export async function paymentAction(invoiceId: string, input: { method: string; amount: string; reference?: string; idempotencyKey?: string }) {
  return run("billing.payment", async (u) => {
    const p = await hms.recordPayment(u, invoiceId, { method: input.method, amountPaise: money(input.amount), reference: input.reference || undefined, idempotencyKey: input.idempotencyKey });
    return { paymentId: p.id, receipt: p.receiptNumber };
  }, "Payment recorded");
}
export async function refundAction(invoiceId: string, input: { method: string; amount: string; reference?: string; reason: string; idempotencyKey?: string }) {
  return run("billing.refund", async (u) => { const p = await hms.refund(u, invoiceId, { ...input, amountPaise: money(input.amount), reference: input.reference || undefined }); return { paymentId: p.id }; }, "Refund recorded");
}
export async function adjustmentAction(invoiceId: string, input: { kind: "DISCOUNT" | "PROCEDURE"; description: string; amount: string; reason: string }) {
  return run(input.kind === "DISCOUNT" ? "billing.adjust" : "billing.charge", async (u) => { await hms.addAdjustment(u, invoiceId, { ...input, amountPaise: money(input.amount) }); return null; }, input.kind === "DISCOUNT" ? "Discount applied" : "Charge added");
}

// ─────────────────────────────── wards
export async function admitAction(input: unknown) {
  return run("ward.admit", async (u) => { const a = await hms.admit(u, input); return { id: a.id }; }, "Patient admitted");
}
export async function transferAction(admissionId: string, input: unknown) {
  return run("ward.transfer", async (u) => { await hms.transfer(u, admissionId, input); return null; }, "Patient transferred");
}
export async function dischargeAction(admissionId: string, input: unknown) {
  return run("ward.discharge", async (u) => { await hms.discharge(u, admissionId, input); return null; }, "Patient discharged — bed sent for cleaning");
}
export async function bedStatusAction(bedId: string, status: "AVAILABLE" | "RESERVED" | "OUT_OF_SERVICE", note?: string) {
  return run("ward.bedStatus", async (u) => { await hms.setBedStatus(u, bedId, status, note); return null; }, status === "AVAILABLE" ? "Bed is ready" : "Bed status updated");
}
export async function completeTaskAction(taskId: string) {
  return run("ward.bedStatus", async (u) => { await hms.completeTask(u, taskId); return null; }, "Task done");
}

// ─────────────────────────────── admin
export async function saveSettingsAction(input: Record<string, string>) {
  return run("settings.manage", async (u) => {
    const data = z.object({
      name: z.string().trim().min(2), address: z.string().default(""), phone: z.string().default(""), email: z.string().default(""),
      gstin: z.string().default(""), registrationNo: z.string().default(""), timezone: z.string().min(3), currency: z.literal("INR"),
      invoicePrefix: z.string().trim().min(1).max(6), receiptPrefix: z.string().trim().min(1).max(6),
    }).parse(input);
    try { new Intl.DateTimeFormat("en", { timeZone: data.timezone }); } catch { throw new DomainError("Unknown time zone.", "VALIDATION"); }
    await prisma.facilitySettings.update({ where: { hospitalId: await currentHospitalId() }, data });
    await audit(prisma, { userId: u.id, action: "SETTINGS_UPDATED", entityType: "FacilitySettings", entityId: "1", details: data });
    return null;
  }, "Settings saved");
}

export type StaffInput = {
  name: string; email: string; role: Role; active: boolean;
  /** Edit only: issue a fresh temporary password (new accounts always get one). */
  resetPassword?: boolean;
  /** Required for doctors: what patients book against. */
  doctor?: { department: string; room: string; fee: string; qualification: string };
};

/**
 * Hospital admins add and edit their own staff. Every account gets a server-generated temporary password,
 * shown to the admin once, which the person must replace at first sign-in. Doctors also get a doctor profile
 * (department, room, fee) and a default Monday to Saturday 09:00 to 17:00 timetable so they can be booked straight away.
 */
export async function saveUserAction(id: string | null, input: StaffInput) {
  return run("users.manage", async (u) => {
    const v = z.object({
      name: z.string().trim().min(2, "Enter the person's full name.").max(120),
      email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
      role: z.enum(["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE", "LAB_TECH", "PHARMACIST", "BILLING"]),
      active: z.boolean(),
      resetPassword: z.boolean().optional(),
      doctor: z.object({ department: z.string().trim().min(2, "Enter the doctor's department.").max(80), room: z.string().trim().min(1, "Enter the consulting room.").max(40), fee: z.string(), qualification: z.string().trim().max(120) }).optional(),
    }).parse(input);
    if (id === u.id && (!v.active || v.role !== "ADMIN")) throw new DomainError("You can't remove your own admin access.", "VALIDATION");
    if (v.role === "DOCTOR" && !v.doctor) throw new DomainError("Add the doctor's department and room.", "VALIDATION");
    // Email identifies a person across the whole platform, so check every hospital (without revealing which).
    const taken = await tenant.platform(() => prisma.user.findUnique({ where: { email: v.email }, select: { id: true } }));
    if (taken && taken.id !== id) throw new DomainError("That email already has an account. Use a different work email.", "VALIDATION");
    const fee = v.doctor ? parseRupees(v.doctor.fee) : null;
    if (v.doctor && (fee === null || fee < 0)) throw new DomainError("Enter the consultation fee, like 500.", "VALIDATION");

    const password = !id || v.resetPassword ? generatePassword() : null;
    const passwordHash = password ? await bcrypt.hash(password, 12) : null;
    const saved = await prisma.$transaction(async (tx) => {
      const data = { name: v.name, email: v.email, role: v.role, active: v.active, ...(passwordHash ? { passwordHash, mustChangePassword: true } : {}) };
      const user = id ? await tx.user.update({ where: { id }, data }) : await tx.user.create({ data: { ...data, passwordHash: passwordHash! } });
      if (v.doctor && fee !== null) {
        const name = v.doctor.department;
        const dept = (await tx.department.findFirst({ where: { name: { equals: name, mode: "insensitive" } } }))
          ?? (await tx.department.create({ data: { name, code: await departmentCode(tx, name) } }));
        const profile = { departmentId: dept.id, room: v.doctor.room, consultationFee: fee, qualification: v.doctor.qualification };
        const existing = await tx.doctor.findUnique({ where: { userId: user.id } });
        if (existing) await tx.doctor.update({ where: { id: existing.id }, data: profile });
        else {
          const doc = await tx.doctor.create({ data: { ...profile, userId: user.id } });
          await tx.doctorSchedule.createMany({ data: [1, 2, 3, 4, 5, 6].map((weekday) => ({ doctorId: doc.id, weekday, startTime: "09:00", endTime: "17:00" })) });
        }
      }
      await audit(tx, { userId: u.id, action: id ? "USER_UPDATED" : "USER_CREATED", entityType: "User", entityId: user.id, details: { role: v.role, active: v.active, passwordIssued: !!password } });
      return user;
    });
    // Deactivation or a new password signs the person out everywhere.
    if (id && (!v.active || password)) await revokeSessions(id, id === u.id);
    return password ? { email: saved.email, name: saved.name, password } : null;
  }, id ? "Staff account saved" : "Staff account created");
}

/** Short unique department code from its name, e.g. "General Surgery" → "GS", then "GS2". */
async function departmentCode(tx: Prisma.TransactionClient, name: string) {
  const base = (name.split(/\s+/).map((w) => w[0]).join("").toUpperCase().replace(/[^A-Z]/g, "") || "DEP").slice(0, 4);
  for (let n = 1; n < 50; n++) {
    const code = n === 1 ? base : `${base}${n}`;
    if (!(await tx.department.findFirst({ where: { code } }))) return code;
  }
  return `${base}${Date.now() % 10000}`;
}

export type ChangePasswordState = { error?: string; field?: "current" | "next" | "confirm" } | null;

/** The signed-in person replaces their password (required after a temporary one is issued). */
export async function changePasswordAction(prev: ChangePasswordState, fd: FormData): Promise<ChangePasswordState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Acts on the signed-in person's own account, inside their hospital (or as the platform for its owner).
  const result = await (user.hospitalId ? tenant.run(user.hospitalId, () => changeOwnPassword(user, fd)) : tenant.platform(() => changeOwnPassword(user, fd)));
  void prev;
  if (result) return result;
  redirect(homeFor(user.role));
}

async function changeOwnPassword(user: SessionUser, fd: FormData): Promise<ChangePasswordState> {
  const current = String(fd.get("current") ?? "").slice(0, 200);
  const next = String(fd.get("next") ?? "").slice(0, 200);
  const confirm = String(fd.get("confirm") ?? "").slice(0, 200);
  const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true, email: true, name: true } });
  if (!(await bcrypt.compare(current, row.passwordHash))) {
    await audit(prisma, { userId: user.id, action: "PASSWORD_CHANGE_FAILED", entityType: "User", entityId: user.id, outcome: "failed" });
    return { error: "Your current password isn't right.", field: "current" };
  }
  const problem = passwordProblem(next, row);
  if (problem) return { error: problem, field: "next" };
  if (next !== confirm) return { error: "The two new passwords don't match.", field: "confirm" };
  if (await bcrypt.compare(next, row.passwordHash)) return { error: "Choose a password you haven't used here.", field: "next" };
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(next, 12), mustChangePassword: false, passwordChangedAt: new Date() } });
  await revokeSessions(user.id, true); // sign out every other device
  await audit(prisma, { userId: user.id, action: "PASSWORD_CHANGED", entityType: "User", entityId: user.id });
  return null;
}
