import "server-only";
import { z } from "zod";
import type { PaymentMethod, Prisma } from "@prisma/client";
import { prisma, currentHospitalId } from "./db";
import { audit } from "./audit";
import { DomainError } from "./errors";
import { fromISO, hotelToday, isISODate, toISO, type ISODate } from "./dates";
import { formatMoney } from "./money";
import { ensureInvoice, nextNumber, postCharge, summarizeInvoice } from "./billing";
import { verifyCredentials, type SessionUser } from "./auth";

type Tx = Prisma.TransactionClient;
const TX = { timeout: 15000 } as const;
const isoDate = z.string().refine(isISODate, "must be a valid date");

export async function getSettings(tx: Tx | typeof prisma = prisma) {
  // One settings row per hospital; the hospital filter is applied automatically.
  return (await tx.facilitySettings.findFirst()) ?? (await tx.facilitySettings.create({ data: {} }));
}
export async function today() {
  return hotelToday((await getSettings()).timezone);
}
export function nowHHMM(tz: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

async function doctorProfile(user: SessionUser, tx: Tx | typeof prisma = prisma) {
  const d = await tx.doctor.findUnique({ where: { userId: user.id } });
  if (!d) throw new DomainError("Your account isn't linked to a doctor profile.", "AUTH");
  return d;
}

// ═══════════════════════════════════════════ patients

const phoneRe = /^[+\d][\d\s-]{6,18}$/;
export const patientInput = z.object({
  firstName: z.string().trim().min(1, "is required").max(80),
  lastName: z.string().trim().max(80).default(""),
  dob: isoDate,
  sex: z.enum(["FEMALE", "MALE", "OTHER"]),
  phone: z.string().trim().regex(phoneRe, "must be a valid phone number"),
  email: z.string().trim().email().optional().or(z.literal("").transform(() => undefined)),
  address: z.string().trim().max(240).optional(),
  bloodGroup: z.string().trim().max(4).optional(),
  allergies: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  allergiesReviewed: z.boolean().default(false),
  emergencyName: z.string().trim().max(80).optional(),
  emergencyPhone: z.string().trim().max(20).optional(),
});

/** Patient ids whose phone digits contain the given digits (formatting-insensitive). */
export async function patientIdsByPhone(digits: string) {
  const d = digits.replace(/\D/g, "").slice(-10);
  if (d.length < 4) return [];
  const h = await currentHospitalId();
  const rows = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Patient" WHERE "hospitalId" = ${h} AND regexp_replace(phone, '[^0-9]', '', 'g') LIKE ${"%" + d + "%"} LIMIT 50`;
  return rows.map((r) => r.id);
}

/** Possible duplicates: same phone, or same name + date of birth. */
export async function findDuplicates(input: { firstName: string; lastName: string; dob: string; phone: string }) {
  const digits = input.phone.replace(/\D/g, "").slice(-10);
  // Compare phone digits only — stored numbers keep their formatting ("+91 90000 10003").
  const phoneHits = digits.length >= 7
    ? await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Patient" WHERE "hospitalId" = ${await currentHospitalId()} AND right(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = ${digits}`
    : [];
  const candidates = await prisma.patient.findMany({
    where: {
      OR: [
        { id: { in: phoneHits.map((h) => h.id) } },
        { firstName: { equals: input.firstName.trim(), mode: "insensitive" }, lastName: { equals: input.lastName.trim(), mode: "insensitive" }, dob: fromISO(input.dob) },
      ],
    },
    take: 10,
  });
  return candidates
    .filter((p) => p.phone.replace(/\D/g, "").slice(-10) === digits || (p.firstName.toLowerCase() === input.firstName.trim().toLowerCase() && toISO(p.dob) === input.dob))
    .map((p) => ({ id: p.id, mrn: p.mrn, name: `${p.firstName} ${p.lastName}`.trim(), dob: toISO(p.dob), phone: p.phone, match: p.phone.replace(/\D/g, "").slice(-10) === digits ? "phone" : "name + date of birth" }));
}

export async function registerPatient(user: SessionUser, raw: unknown, opts: { confirmNotDuplicate: boolean }) {
  const input = patientInput.parse(raw);
  if (input.dob > (await today())) throw new DomainError("Date of birth can't be in the future.", "VALIDATION");
  if (!opts.confirmNotDuplicate) {
    const dups = await findDuplicates(input);
    if (dups.length) throw new DomainError("Possible existing record found. Review before creating a new one.", "POSSIBLE_DUPLICATE", dups);
  }
  return prisma.$transaction(async (tx) => {
    const mrn = await nextNumber(tx, "mrn");
    const p = await tx.patient.create({ data: { ...input, mrn, dob: fromISO(input.dob) } });
    await audit(tx, { userId: user.id, action: "PATIENT_REGISTERED", entityType: "Patient", entityId: p.id, details: { mrn, duplicateOverride: opts.confirmNotDuplicate } });
    return p;
  });
}

export async function updatePatient(user: SessionUser, id: string, raw: unknown) {
  const input = patientInput.partial().parse(raw);
  const p = await prisma.patient.update({ where: { id }, data: { ...input, dob: input.dob ? fromISO(input.dob) : undefined } });
  await audit(prisma, { userId: user.id, action: "PATIENT_UPDATED", entityType: "Patient", entityId: id, details: { fields: Object.keys(input) } });
  return p;
}

// ═══════════════════════════════════════════ OPD scheduling

export async function slotsFor(doctorId: string, date: ISODate) {
  const doctor = await prisma.doctor.findUniqueOrThrow({ where: { id: doctorId }, include: { schedules: true } });
  const weekday = fromISO(date).getUTCDay();
  const sessions = doctor.schedules.filter((s) => s.weekday === weekday);
  const taken = await prisma.appointment.findMany({ where: { doctorId, date: fromISO(date), slotTime: { not: null }, status: { notIn: ["CANCELLED", "NO_SHOW"] } }, select: { slotTime: true } });
  const takenSet = new Set(taken.map((t) => t.slotTime));
  const s = await getSettings();
  const t = hotelToday(s.timezone);
  const now = date === t ? toMin(nowHHMM(s.timezone)) : -1;
  const slots: { time: string; free: boolean; past: boolean }[] = [];
  for (const sess of sessions) {
    for (let m = toMin(sess.startTime); m + doctor.slotMinutes <= toMin(sess.endTime); m += doctor.slotMinutes) {
      const time = toHHMM(m);
      slots.push({ time, free: !takenSet.has(time), past: date < t || m < now });
    }
  }
  return { slots, slotMinutes: doctor.slotMinutes, works: sessions.length > 0 };
}

async function nextToken(tx: Tx, doctorId: string, date: ISODate) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"token:" + doctorId + ":" + date}))`;
  const max = await tx.appointment.aggregate({ where: { doctorId, date: fromISO(date) }, _max: { token: true } });
  return (max._max.token ?? 0) + 1;
}

const bookInput = z.object({
  patientId: z.string().min(1, "choose a patient"),
  doctorId: z.string().min(1, "choose a doctor"),
  date: isoDate,
  slotTime: z.string().regex(/^\d{2}:\d{2}$/, "choose a slot"),
  reason: z.string().trim().max(200).default(""),
});

export async function bookAppointment(user: SessionUser, raw: unknown) {
  const input = bookInput.parse(raw);
  const t = await today();
  if (input.date < t) throw new DomainError("Appointments can't be booked in the past.", "VALIDATION");
  const { slots } = await slotsFor(input.doctorId, input.date);
  const slot = slots.find((s) => s.time === input.slotTime);
  if (!slot) throw new DomainError("The doctor isn't consulting at that time.", "VALIDATION");
  if (slot.past) throw new DomainError("That slot has already passed.", "VALIDATION");
  return prisma.$transaction(async (tx) => {
    const token = await nextToken(tx, input.doctorId, input.date);
    const a = await tx.appointment.create({ data: { ...input, date: fromISO(input.date), token, type: "SCHEDULED" } });
    await audit(tx, { userId: user.id, action: "APPOINTMENT_BOOKED", entityType: "Appointment", entityId: a.id, details: { date: input.date, slot: input.slotTime, token } });
    return a;
  }, TX);
}

/** Walk-in: token issued now and the patient is checked in immediately. */
export async function addWalkIn(user: SessionUser, raw: unknown) {
  const input = z.object({ patientId: z.string().min(1), doctorId: z.string().min(1), reason: z.string().trim().max(200).default("") }).parse(raw);
  const t = await today();
  return prisma.$transaction(async (tx) => {
    const token = await nextToken(tx, input.doctorId, t);
    const a = await tx.appointment.create({ data: { ...input, date: fromISO(t), token, type: "WALK_IN", status: "BOOKED" } });
    await audit(tx, { userId: user.id, action: "WALK_IN_ADDED", entityType: "Appointment", entityId: a.id, details: { token } });
    await checkInTx(tx, user, a.id);
    return a;
  }, TX);
}

async function checkInTx(tx: Tx, user: SessionUser, appointmentId: string) {
  const a = await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId }, include: { doctor: { include: { user: true, department: true } } } });
  const t = hotelToday((await getSettings(tx)).timezone);
  if (a.status !== "BOOKED") throw new DomainError(`This visit is already ${a.status.toLowerCase().replace("_", " ")}.`, "STATE");
  if (toISO(a.date) !== t) throw new DomainError(`This appointment is for ${toISO(a.date)}. Reschedule it to today first.`, "STATE");
  const updated = await tx.appointment.updateMany({ where: { id: appointmentId, status: "BOOKED" }, data: { status: "CHECKED_IN", checkedInAt: new Date() } });
  if (updated.count === 0) throw new DomainError("Someone else just checked this patient in.", "STATE");
  const enc = await tx.encounter.create({ data: { patientId: a.patientId, doctorId: a.doctorId, appointmentId: a.id, type: "OPD" } });
  const inv = await ensureInvoice(tx, a.patientId, enc.id);
  await postCharge(tx, inv.id, {
    category: "CONSULTATION",
    description: `OPD consultation — ${a.doctor.user.name} (${a.doctor.department.name})`,
    unitPrice: a.doctor.consultationFee,
    sourceKey: `appointment:${a.id}`,
    createdById: user.id,
  });
  await audit(tx, { userId: user.id, action: "CHECKED_IN", entityType: "Appointment", entityId: a.id, details: { token: a.token } });
  return enc;
}

export async function checkIn(user: SessionUser, appointmentId: string) {
  return prisma.$transaction((tx) => checkInTx(tx, user, appointmentId), TX);
}

export async function reschedule(user: SessionUser, appointmentId: string, raw: unknown) {
  const input = z.object({ date: isoDate, slotTime: z.string().regex(/^\d{2}:\d{2}$/, "choose a slot"), doctorId: z.string().optional() }).parse(raw);
  const a = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  if (a.status !== "BOOKED") throw new DomainError("Only booked (not yet arrived) visits can be rescheduled.", "STATE");
  const doctorId = input.doctorId ?? a.doctorId;
  const { slots } = await slotsFor(doctorId, input.date);
  const slot = slots.find((s) => s.time === input.slotTime);
  if (!slot || slot.past) throw new DomainError("Choose an upcoming slot when the doctor is consulting.", "VALIDATION");
  return prisma.$transaction(async (tx) => {
    const sameDay = toISO(a.date) === input.date && doctorId === a.doctorId;
    const token = sameDay ? a.token : await nextToken(tx, doctorId, input.date);
    await tx.appointment.update({ where: { id: appointmentId }, data: { date: fromISO(input.date), slotTime: input.slotTime, doctorId, token } });
    await audit(tx, { userId: user.id, action: "APPOINTMENT_RESCHEDULED", entityType: "Appointment", entityId: appointmentId, details: { from: [toISO(a.date), a.slotTime], to: [input.date, input.slotTime] } });
  }, TX);
}

export async function cancelOrNoShow(user: SessionUser, appointmentId: string, kind: "cancel" | "noshow", reason: string) {
  if (!reason || reason.trim().length < 3) throw new DomainError("Give a short reason.", "VALIDATION");
  const a = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  if (a.status !== "BOOKED") throw new DomainError("Only visits that haven't checked in can be cancelled or marked no-show.", "STATE");
  if (kind === "noshow" && toISO(a.date) > (await today())) throw new DomainError("A future visit can't be a no-show.", "STATE");
  await prisma.$transaction(async (tx) => {
    await tx.appointment.update({ where: { id: appointmentId }, data: { status: kind === "cancel" ? "CANCELLED" : "NO_SHOW", cancelReason: reason.trim() } });
    await audit(tx, { userId: user.id, action: kind === "cancel" ? "APPOINTMENT_CANCELLED" : "NO_SHOW", entityType: "Appointment", entityId: appointmentId, reason });
  });
}

/** Doctor calls the next patient in. */
export async function startConsultation(user: SessionUser, appointmentId: string) {
  const doc = await doctorProfile(user);
  return prisma.$transaction(async (tx) => {
    const a = await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId }, include: { encounter: true } });
    if (a.doctorId !== doc.id) throw new DomainError("This patient is in another doctor's queue.", "AUTH");
    if (a.status !== "CHECKED_IN" && a.status !== "IN_CONSULTATION") throw new DomainError("The patient hasn't checked in yet.", "STATE");
    await tx.appointment.update({ where: { id: a.id }, data: { status: "IN_CONSULTATION", calledAt: a.calledAt ?? new Date() } });
    await audit(tx, { userId: user.id, action: "CONSULTATION_STARTED", entityType: "Appointment", entityId: a.id });
    return a.encounter!;
  });
}

// ═══════════════════════════════════════════ clinical

async function openEncounterForDoctor(tx: Tx | typeof prisma, user: SessionUser, encounterId: string) {
  const enc = await tx.encounter.findUniqueOrThrow({ where: { id: encounterId } });
  const doc = await doctorProfile(user, tx);
  if (enc.doctorId !== doc.id) throw new DomainError("Only the treating doctor can change this encounter.", "AUTH");
  if (enc.status !== "OPEN") throw new DomainError("This encounter is closed.", "STATE");
  return { enc, doc };
}

const vitalsInput = z.object({
  temp: z.string().optional(), pulse: z.coerce.number().int().min(20).max(250).optional(), bpSystolic: z.coerce.number().int().min(50).max(260).optional(),
  bpDiastolic: z.coerce.number().int().min(30).max(180).optional(), respRate: z.coerce.number().int().min(4).max(80).optional(), spo2: z.coerce.number().int().min(50).max(100).optional(),
  weightKg: z.string().optional(), heightCm: z.coerce.number().int().min(30).max(250).optional(),
});

/** Parse "37.4" → 374 (tenths) without floats. */
function tenths(s?: string) {
  if (!s) return undefined;
  const m = /^(\d{1,3})(?:\.(\d))?$/.exec(s.trim());
  return m ? Number(m[1]) * 10 + Number(m[2] ?? 0) : null;
}
function grams(s?: string) {
  if (!s) return undefined;
  const m = /^(\d{1,3})(?:\.(\d{1,3}))?$/.exec(s.trim());
  return m ? Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0")) : null;
}

export async function recordVitals(user: SessionUser, encounterId: string, raw: unknown) {
  const v = vitalsInput.parse(raw);
  const tempDeciC = tenths(v.temp);
  const weightG = grams(v.weightKg);
  if (tempDeciC === null || (tempDeciC !== undefined && (tempDeciC < 300 || tempDeciC > 440))) throw new DomainError("Temperature should be in °C, e.g. 37.2", "VALIDATION");
  if (weightG === null) throw new DomainError("Weight should be in kg, e.g. 64.5", "VALIDATION");
  if (v.bpSystolic && v.bpDiastolic && v.bpDiastolic >= v.bpSystolic) throw new DomainError("Diastolic must be lower than systolic.", "VALIDATION");
  const enc = await prisma.encounter.findUniqueOrThrow({ where: { id: encounterId } });
  if (enc.status !== "OPEN") throw new DomainError("This encounter is closed.", "STATE");
  if (Object.values(v).every((x) => x === undefined || x === "")) throw new DomainError("Enter at least one measurement.", "VALIDATION");
  return prisma.vitals.create({
    data: { patientId: enc.patientId, encounterId, recordedById: user.id, tempDeciC, pulse: v.pulse, bpSystolic: v.bpSystolic, bpDiastolic: v.bpDiastolic, respRate: v.respRate, spo2: v.spo2, weightG, heightCm: v.heightCm },
  });
}

const noteInput = z.object({
  complaint: z.string().max(4000).default(""), history: z.string().max(8000).default(""), examination: z.string().max(8000).default(""),
  diagnosis: z.string().max(2000).default(""), plan: z.string().max(8000).default(""),
});

export async function saveNoteDraft(user: SessionUser, encounterId: string, raw: unknown) {
  const input = noteInput.parse(raw);
  return prisma.$transaction(async (tx) => {
    await openEncounterForDoctor(tx, user, encounterId);
    const existing = await tx.clinicalNote.findUnique({ where: { encounterId } });
    if (existing?.status === "SIGNED") throw new DomainError("This note is signed. Use Amend to change it.", "SIGNED");
    return existing
      ? tx.clinicalNote.update({ where: { id: existing.id }, data: input })
      : tx.clinicalNote.create({ data: { ...input, encounterId, authorId: user.id } });
  });
}

export async function signNote(user: SessionUser, encounterId: string, raw: unknown) {
  const input = noteInput.parse(raw);
  if (!input.diagnosis.trim() || !input.complaint.trim()) throw new DomainError("Add the presenting complaint and the clinician's diagnosis before signing.", "VALIDATION");
  return prisma.$transaction(async (tx) => {
    await openEncounterForDoctor(tx, user, encounterId);
    const existing = await tx.clinicalNote.findUnique({ where: { encounterId } });
    if (existing?.status === "SIGNED") throw new DomainError("Already signed.", "SIGNED");
    const note = existing
      ? await tx.clinicalNote.update({ where: { id: existing.id }, data: { ...input, status: "SIGNED", signedAt: new Date(), signedById: user.id } })
      : await tx.clinicalNote.create({ data: { ...input, encounterId, authorId: user.id, status: "SIGNED", signedAt: new Date(), signedById: user.id } });
    await audit(tx, { userId: user.id, action: "NOTE_SIGNED", entityType: "ClinicalNote", entityId: note.id, details: { encounterId } });
    return note;
  });
}

export async function amendNote(user: SessionUser, encounterId: string, raw: unknown) {
  const input = noteInput.extend({ reason: z.string().trim().min(5, "explain the amendment (5+ characters)") }).parse(raw);
  const { reason, ...content } = input;
  const doc = await doctorProfile(user);
  return prisma.$transaction(async (tx) => {
    const note = await tx.clinicalNote.findUniqueOrThrow({ where: { encounterId }, include: { encounter: true } });
    if (note.status !== "SIGNED") throw new DomainError("Only signed notes are amended. Edit the draft instead.", "STATE");
    if (note.encounter.doctorId !== doc.id) throw new DomainError("Only the treating doctor can amend this note.", "AUTH");
    const previous = { complaint: note.complaint, history: note.history, examination: note.examination, diagnosis: note.diagnosis, plan: note.plan, version: note.version };
    await tx.noteAmendment.create({ data: { noteId: note.id, authorId: user.id, reason, previous } });
    await tx.clinicalNote.update({ where: { id: note.id }, data: { ...content, version: note.version + 1 } });
    await audit(tx, { userId: user.id, action: "NOTE_AMENDED", entityType: "ClinicalNote", entityId: note.id, reason, details: { fromVersion: note.version } });
  });
}

const rxInput = z.object({
  items: z.array(z.object({
    drugId: z.string().min(1), dose: z.string().trim().min(1).max(40), frequency: z.string().trim().min(1).max(40),
    durationDays: z.coerce.number().int().min(1).max(365), quantity: z.coerce.number().int().min(1).max(1000), instructions: z.string().trim().max(200).default(""),
  })).min(1, "add at least one medicine"),
});

/** Prescriptions are written and authorised only by the treating doctor. */
export async function authorizePrescription(user: SessionUser, encounterId: string, raw: unknown) {
  const input = rxInput.parse(raw);
  return prisma.$transaction(async (tx) => {
    const { enc, doc } = await openEncounterForDoctor(tx, user, encounterId);
    // Guard against double submission / duplicate orders: a medicine can be active once per visit.
    await tx.$executeRaw`SELECT 1 FROM "Encounter" WHERE id = ${encounterId} FOR UPDATE`;
    const active = await tx.prescriptionItem.findMany({
      where: { drugId: { in: input.items.map((i) => i.drugId) }, prescription: { encounterId, status: { in: ["AUTHORIZED", "DISPENSED"] } } },
      include: { drug: true },
    });
    if (active.length) {
      const names = [...new Set(active.map((a) => `${a.drug.name} ${a.drug.strength}`))].join(", ");
      throw new DomainError(`${names} is already prescribed in this visit. Cancel the existing prescription before prescribing it again.`, "DUPLICATE_RX");
    }
    const rx = await tx.prescription.create({
      data: { encounterId, patientId: enc.patientId, prescriberId: doc.id, status: "AUTHORIZED", authorizedAt: new Date(), items: { create: input.items } },
    });
    await audit(tx, { userId: user.id, action: "PRESCRIPTION_AUTHORIZED", entityType: "Prescription", entityId: rx.id, details: { items: input.items.length } });
    return rx;
  });
}

export async function cancelPrescription(user: SessionUser, rxId: string) {
  return prisma.$transaction(async (tx) => {
    const rx = await tx.prescription.findUniqueOrThrow({ where: { id: rxId } });
    await openEncounterForDoctor(tx, user, rx.encounterId);
    if (rx.status === "DISPENSED") throw new DomainError("Already dispensed — can't cancel.", "STATE");
    await tx.prescription.update({ where: { id: rxId }, data: { status: "CANCELLED" } });
    await audit(tx, { userId: user.id, action: "PRESCRIPTION_CANCELLED", entityType: "Prescription", entityId: rxId });
  });
}

export async function orderLab(user: SessionUser, encounterId: string, raw: unknown) {
  const input = z.object({ testIds: z.array(z.string()).min(1, "choose at least one test"), priority: z.enum(["Routine", "Urgent"]).default("Routine") }).parse(raw);
  return prisma.$transaction(async (tx) => {
    const { enc } = await openEncounterForDoctor(tx, user, encounterId);
    const tests = await tx.labTest.findMany({ where: { id: { in: input.testIds } } });
    const inv = await ensureInvoice(tx, enc.patientId, enc.id);
    for (const t of tests) {
      const o = await tx.labOrder.create({ data: { encounterId, patientId: enc.patientId, testId: t.id, orderedById: user.id, priority: input.priority, refRange: t.refRange, resultUnit: t.unit } });
      await postCharge(tx, inv.id, { category: "LAB", description: `Lab — ${t.name}`, unitPrice: t.price, sourceKey: `lab:${o.id}`, createdById: user.id });
    }
    await audit(tx, { userId: user.id, action: "LAB_ORDERED", entityType: "Encounter", entityId: encounterId, details: { tests: tests.map((t) => t.code) } });
  }, TX);
}

export async function completeEncounter(user: SessionUser, encounterId: string, raw: unknown) {
  const input = z.object({ followUpDate: isoDate.optional().or(z.literal("").transform(() => undefined)), followUpNotes: z.string().max(1000).default("") }).parse(raw);
  return prisma.$transaction(async (tx) => {
    const { enc } = await openEncounterForDoctor(tx, user, encounterId);
    if (enc.type !== "OPD") throw new DomainError("Inpatient encounters close at discharge.", "STATE");
    const note = await tx.clinicalNote.findUnique({ where: { encounterId } });
    if (note?.status !== "SIGNED") throw new DomainError("Sign the consultation note before completing the visit.", "UNSIGNED");
    await tx.encounter.update({ where: { id: encounterId }, data: { status: "CLOSED", closedAt: new Date(), followUpDate: input.followUpDate ? fromISO(input.followUpDate) : null, followUpNotes: input.followUpNotes } });
    if (enc.appointmentId) await tx.appointment.update({ where: { id: enc.appointmentId }, data: { status: "COMPLETED", completedAt: new Date() } });
    await audit(tx, { userId: user.id, action: "ENCOUNTER_COMPLETED", entityType: "Encounter", entityId: encounterId, details: { followUp: input.followUpDate ?? null } });
  });
}

// ═══════════════════════════════════════════ lab

export async function labAdvance(user: SessionUser, orderId: string, step: "collect" | "process" | "verify" | "result", raw?: unknown) {
  return prisma.$transaction(async (tx) => {
    const o = await tx.labOrder.findUniqueOrThrow({ where: { id: orderId }, include: { test: true } });
    const expect = { collect: "ORDERED", process: "SAMPLE_COLLECTED", result: "PROCESSING", verify: "PROCESSING" } as const;
    if (o.status !== expect[step]) throw new DomainError(`This order is ${o.status.toLowerCase().replace("_", " ")} — it can't move to that step.`, "STATE");
    if (step === "collect") await tx.labOrder.update({ where: { id: orderId }, data: { status: "SAMPLE_COLLECTED", collectedAt: new Date(), collectedById: user.id } });
    if (step === "process") await tx.labOrder.update({ where: { id: orderId }, data: { status: "PROCESSING", processingAt: new Date() } });
    if (step === "result") {
      const r = z.object({ value: z.string().trim().min(1, "enter the result").max(80), flag: z.enum(["", "LOW", "HIGH", "CRITICAL", "ABNORMAL"]).default(""), note: z.string().max(400).default("") }).parse(raw);
      await tx.labOrder.update({ where: { id: orderId }, data: { resultValue: r.value, flag: r.flag || null, resultNote: r.note || null, resultEnteredById: user.id, resultEnteredAt: new Date() } });
    }
    if (step === "verify") {
      if (!o.resultValue) throw new DomainError("Enter a result before verifying.", "VALIDATION");
      await tx.labOrder.update({ where: { id: orderId }, data: { status: "VERIFIED", verifiedAt: new Date(), verifiedById: user.id } });
      await audit(tx, { userId: user.id, action: "RESULT_VERIFIED", entityType: "LabOrder", entityId: orderId, details: { test: o.test.code, flagged: !!o.flag } });
    }
  });
}

// ═══════════════════════════════════════════ pharmacy

/** Dispense a whole authorised prescription, first-expiring batch first. Atomic. */
export async function dispense(user: SessionUser, prescriptionId: string, requestKey?: string) {
  const t = await today();
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Prescription" WHERE id = ${prescriptionId} FOR UPDATE`;
    const rx = await tx.prescription.findUniqueOrThrow({ where: { id: prescriptionId }, include: { items: { include: { drug: true } }, dispensation: true } });
    // Same request retried after success: return the existing dispensation (no second stock movement).
    if (requestKey && rx.dispensation?.requestKey === requestKey) return rx.dispensation;
    if (rx.dispensation || rx.status === "DISPENSED") throw new DomainError("This prescription has already been dispensed.", "DUPLICATE_DISPENSE");
    if (rx.status !== "AUTHORIZED") throw new DomainError("Only doctor-authorised prescriptions can be dispensed.", "STATE");
    const disp = await tx.dispensation.create({ data: { prescriptionId, dispensedById: user.id, requestKey } });
    const enc = await tx.encounter.findUniqueOrThrow({ where: { id: rx.encounterId } });
    const inv = await ensureInvoice(tx, rx.patientId, enc.id);
    for (const item of rx.items) {
      let need = item.quantity;
      const batches = await tx.drugBatch.findMany({ where: { drugId: item.drugId, quantity: { gt: 0 }, expiry: { gt: fromISO(t) } }, orderBy: { expiry: "asc" } });
      const available = batches.reduce((a, b) => a + b.quantity, 0);
      if (available < need) throw new DomainError(`Not enough in-date stock of ${item.drug.name} ${item.drug.strength}: need ${need}, have ${available}. Nothing was dispensed.`, "STOCK");
      for (const b of batches) {
        if (need === 0) break;
        const take = Math.min(need, b.quantity);
        // Conditional decrement: fails if a concurrent dispense already took the stock.
        const res = await tx.drugBatch.updateMany({ where: { id: b.id, quantity: { gte: take } }, data: { quantity: { decrement: take } } });
        if (res.count === 0) throw new DomainError("Stock changed while dispensing. Please try again.", "STOCK");
        await tx.dispenseLine.create({ data: { dispensationId: disp.id, itemId: item.id, batchId: b.id, quantity: take } });
        need -= take;
      }
      await postCharge(tx, inv.id, { category: "PHARMACY", description: `${item.drug.name} ${item.drug.strength} ${item.drug.form}`, quantity: item.quantity, unitPrice: item.drug.unitPrice, taxBps: item.drug.taxBps, sourceKey: `dispense:${item.id}`, createdById: user.id });
    }
    await tx.prescription.update({ where: { id: prescriptionId }, data: { status: "DISPENSED" } });
    await audit(tx, { userId: user.id, action: "DISPENSED", entityType: "Prescription", entityId: prescriptionId, details: { items: rx.items.length } });
    return disp;
  }, TX);
}

export async function receiveStock(user: SessionUser, raw: unknown) {
  const input = z.object({ drugId: z.string().min(1), batchNo: z.string().trim().min(1).max(30), expiry: isoDate, quantity: z.coerce.number().int().min(1).max(100000) }).parse(raw);
  if (input.expiry <= (await today())) throw new DomainError("This batch has already expired.", "VALIDATION");
  return prisma.$transaction(async (tx) => {
    const b = await tx.drugBatch.upsert({
      where: { drugId_batchNo: { drugId: input.drugId, batchNo: input.batchNo } },
      update: { quantity: { increment: input.quantity } },
      create: { drugId: input.drugId, batchNo: input.batchNo, expiry: fromISO(input.expiry), quantity: input.quantity },
    });
    await audit(tx, { userId: user.id, action: "STOCK_RECEIVED", entityType: "DrugBatch", entityId: b.id, details: input });
  });
}

// ═══════════════════════════════════════════ billing desk

const REF_REQUIRED: PaymentMethod[] = ["UPI", "CARD", "BANK_TRANSFER", "INSURANCE"];

export async function invoiceWithSummary(invoiceId: string, tx: Tx | typeof prisma = prisma) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { lines: { orderBy: { createdAt: "asc" } }, payments: { orderBy: { createdAt: "asc" } } } });
  return { inv, summary: summarizeInvoice(inv.lines, inv.payments) };
}

export async function recordPayment(user: SessionUser, invoiceId: string, raw: unknown) {
  const input = z.object({ method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "INSURANCE"]), amountPaise: z.coerce.number().int().positive("must be more than zero").max(100_000_000), reference: z.string().trim().max(80).optional(), idempotencyKey: z.string().uuid().optional() }).parse(raw);
  if (REF_REQUIRED.includes(input.method) && !input.reference) throw new DomainError("Enter the transaction reference (UPI ref, card slip, UTR or claim number).", "VALIDATION");
  if (input.reference && /\b\d{13,19}\b/.test(input.reference.replace(/[\s-]/g, ""))) throw new DomainError("That looks like a card number. Store only the slip or approval reference.", "VALIDATION");
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
    // A retried submission (same key) returns the original payment instead of charging twice.
    if (input.idempotencyKey) {
      const prior = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (prior) {
        if (prior.invoiceId !== invoiceId) throw new DomainError("This payment request was already used for another invoice.", "IDEMPOTENCY");
        return prior;
      }
    }
    const { inv, summary } = await invoiceWithSummary(invoiceId, tx);
    if (inv.status === "VOID") throw new DomainError("This invoice is void.", "STATE");
    if (input.amountPaise > summary.balance) throw new DomainError(summary.balance <= 0 ? "Nothing is due on this invoice." : `That's more than the ${formatMoney(summary.balance)} due.`, "OVERPAY");
    const p = await tx.payment.create({ data: { invoiceId, kind: "PAYMENT", method: input.method, amount: input.amountPaise, reference: input.reference, idempotencyKey: input.idempotencyKey, receiptNumber: await nextNumber(tx, "receipt"), receivedById: user.id } });
    if (summary.balance - input.amountPaise === 0) await tx.invoice.update({ where: { id: invoiceId }, data: { status: "PAID" } });
    await audit(tx, { userId: user.id, action: "PAYMENT_RECORDED", entityType: "Invoice", entityId: invoiceId, details: { amount: input.amountPaise, method: input.method, receipt: p.receiptNumber } });
    return p;
  });
}

export async function refund(user: SessionUser, invoiceId: string, raw: unknown) {
  const input = z.object({ method: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "INSURANCE"]), amountPaise: z.coerce.number().int().positive(), reference: z.string().trim().max(80).optional(), reason: z.string().trim().min(5, "explain the refund").max(300), idempotencyKey: z.string().uuid().optional() }).parse(raw);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
    if (input.idempotencyKey) {
      const prior = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (prior) return prior;
    }
    const { summary } = await invoiceWithSummary(invoiceId, tx);
    const refundable = summary.paid - summary.refunded;
    if (input.amountPaise > refundable) throw new DomainError(`At most ${formatMoney(refundable)} can be refunded.`, "OVERPAY");
    const p = await tx.payment.create({ data: { invoiceId, kind: "REFUND", method: input.method, amount: input.amountPaise, reference: input.reference, reason: input.reason, idempotencyKey: input.idempotencyKey, receiptNumber: await nextNumber(tx, "receipt"), receivedById: user.id } });
    await tx.invoice.update({ where: { id: invoiceId }, data: { status: summary.balance + input.amountPaise === 0 ? "PAID" : "OPEN" } });
    await audit(tx, { userId: user.id, action: "REFUND", entityType: "Invoice", entityId: invoiceId, reason: input.reason, details: { amount: input.amountPaise, method: input.method } });
    return p;
  });
}

export async function addAdjustment(user: SessionUser, invoiceId: string, raw: unknown) {
  const input = z.object({ kind: z.enum(["DISCOUNT", "PROCEDURE"]), description: z.string().trim().min(3).max(120), amountPaise: z.coerce.number().int().positive(), reason: z.string().trim().max(200).default("") }).parse(raw);
  if (input.kind === "DISCOUNT" && input.reason.length < 5) throw new DomainError("Give a reason for the discount.", "VALIDATION");
  return prisma.$transaction(async (tx) => {
    const { inv, summary } = await invoiceWithSummary(invoiceId, tx);
    if (inv.status === "VOID") throw new DomainError("This invoice is void.", "STATE");
    if (input.kind === "DISCOUNT" && input.amountPaise > summary.balance) throw new DomainError(`A discount can't exceed the ${formatMoney(summary.balance)} balance.`, "VALIDATION");
    await postCharge(tx, invoiceId, { category: input.kind === "DISCOUNT" ? "ADJUSTMENT" : "PROCEDURE", description: input.description, unitPrice: input.kind === "DISCOUNT" ? -input.amountPaise : input.amountPaise, createdById: user.id });
    const after = await invoiceWithSummary(invoiceId, tx);
    await tx.invoice.update({ where: { id: invoiceId }, data: { status: after.summary.balance === 0 ? "PAID" : "OPEN" } });
    await audit(tx, { userId: user.id, action: input.kind === "DISCOUNT" ? "DISCOUNT_APPLIED" : "CHARGE_ADDED", entityType: "Invoice", entityId: invoiceId, reason: input.reason || null, details: { amount: input.amountPaise, description: input.description } });
  });
}

// ═══════════════════════════════════════════ wards

function bedDays(start: Date, end: Date) {
  return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86_400_000));
}

async function occupyBed(tx: Tx, user: SessionUser, admissionId: string, bedId: string, requestKey?: string) {
  // Conditional status flip + partial unique index = no double allocation, even concurrently.
  const flipped = await tx.bed.updateMany({ where: { id: bedId, status: { in: ["AVAILABLE", "RESERVED"] } }, data: { status: "OCCUPIED", statusAt: new Date(), statusNote: null } });
  if (flipped.count === 0) {
    const b = await tx.bed.findUnique({ where: { id: bedId } });
    throw new DomainError(`Bed ${b?.label ?? ""} is ${b ? b.status.toLowerCase().replaceAll("_", " ") : "missing"} — it can't be allocated.`, "BED_TAKEN");
  }
  return tx.bedAssignment.create({ data: { admissionId, bedId, assignedById: user.id, requestKey } });
}

async function releaseBed(tx: Tx, user: SessionUser, admissionId: string, reason: string) {
  const current = await tx.bedAssignment.findFirst({ where: { admissionId, endedAt: null }, include: { bed: { include: { room: { include: { ward: true } } } } } });
  if (!current) return null;
  const end = new Date();
  await tx.bedAssignment.update({ where: { id: current.id }, data: { endedAt: end, endReason: reason } });
  await tx.bed.update({ where: { id: current.bedId }, data: { status: "CLEANING", statusAt: end, statusNote: `Released: ${reason}` } });
  await tx.handoffTask.create({ data: { bedId: current.bedId, kind: "Clean bed", detail: `${current.bed.label} released after ${reason.toLowerCase()}` } });
  const adm = await tx.admission.findUniqueOrThrow({ where: { id: admissionId }, include: { encounter: true } });
  const inv = await ensureInvoice(tx, adm.patientId, adm.encounter!.id);
  const days = bedDays(current.startedAt, end);
  await postCharge(tx, inv.id, { category: "BED", description: `Bed ${current.bed.label} · ${current.bed.room.ward.name} · ${days} day${days === 1 ? "" : "s"}`, quantity: days, unitPrice: current.bed.room.ward.dailyRate, sourceKey: `bed:${current.id}`, createdById: user.id });
  return current;
}

export async function admit(user: SessionUser, raw: unknown) {
  const input = z.object({ patientId: z.string().min(1, "choose a patient"), doctorId: z.string().min(1, "choose the admitting doctor"), bedId: z.string().min(1, "choose a bed"), reason: z.string().trim().min(3, "is required").max(300), requestKey: z.string().uuid().optional() }).parse(raw);
  if (input.requestKey) {
    const prior = await prisma.bedAssignment.findUnique({ where: { requestKey: input.requestKey }, include: { admission: true } });
    if (prior) return prior.admission; // retried admit after success
  }
  return prisma.$transaction(async (tx) => {
    const adm = await tx.admission.create({ data: { patientId: input.patientId, doctorId: input.doctorId, reason: input.reason } });
    const enc = await tx.encounter.create({ data: { patientId: input.patientId, doctorId: input.doctorId, type: "IPD", admissionId: adm.id } });
    await ensureInvoice(tx, input.patientId, enc.id);
    const a = await occupyBed(tx, user, adm.id, input.bedId, input.requestKey);
    await tx.handoffTask.create({ data: { admissionId: adm.id, bedId: input.bedId, kind: "Admission handoff", detail: "Orient patient, record admission vitals, confirm allergies" } });
    await audit(tx, { userId: user.id, action: "ADMITTED", entityType: "Admission", entityId: adm.id, details: { bedId: input.bedId, assignment: a.id } });
    return adm;
  }, TX);
}

export async function transfer(user: SessionUser, admissionId: string, raw: unknown) {
  const input = z.object({ bedId: z.string().min(1, "choose a bed"), reason: z.string().trim().min(3, "is required").max(200), requestKey: z.string().uuid().optional() }).parse(raw);
  if (input.requestKey && (await prisma.bedAssignment.findUnique({ where: { requestKey: input.requestKey } }))) return; // retried transfer after success
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM "Admission" WHERE id = ${admissionId} FOR UPDATE`;
    const adm = await tx.admission.findUniqueOrThrow({ where: { id: admissionId } });
    if (adm.status !== "ADMITTED") throw new DomainError("The patient has been discharged.", "STATE");
    const from = await tx.bedAssignment.findFirst({ where: { admissionId, endedAt: null }, include: { bed: true } });
    if (from?.bedId === input.bedId) throw new DomainError("The patient is already in that bed.", "VALIDATION");
    // Check target first so a failed transfer changes nothing.
    const target = await tx.bed.findUniqueOrThrow({ where: { id: input.bedId } });
    if (target.status !== "AVAILABLE" && target.status !== "RESERVED") throw new DomainError(`Bed ${target.label} is ${target.status.toLowerCase().replaceAll("_", " ")} — it can't be allocated.`, "BED_TAKEN");
    await releaseBed(tx, user, admissionId, "Transfer");
    await occupyBed(tx, user, admissionId, input.bedId, input.requestKey);
    await tx.handoffTask.create({ data: { admissionId, bedId: input.bedId, kind: "Transfer handoff", detail: `From ${from?.bed.label ?? "—"}: ${input.reason}` } });
    await audit(tx, { userId: user.id, action: "TRANSFERRED", entityType: "Admission", entityId: admissionId, reason: input.reason, details: { from: from?.bed.label ?? null, to: target.label } });
  }, TX);
}

export async function discharge(user: SessionUser, admissionId: string, raw: unknown) {
  const input = z.object({ summary: z.string().trim().min(10, "write a discharge summary (10+ characters)").max(8000) }).parse(raw);
  await doctorProfile(user);
  return prisma.$transaction(async (tx) => {
    const adm = await tx.admission.findUniqueOrThrow({ where: { id: admissionId }, include: { encounter: true } });
    if (adm.status !== "ADMITTED") throw new DomainError("Already discharged.", "STATE");
    await releaseBed(tx, user, admissionId, "Discharge");
    await tx.admission.update({ where: { id: admissionId }, data: { status: "DISCHARGED", dischargedAt: new Date(), dischargeSummary: input.summary } });
    await tx.encounter.update({ where: { id: adm.encounter!.id }, data: { status: "CLOSED", closedAt: new Date() } });
    await tx.handoffTask.updateMany({ where: { admissionId, status: "OPEN" }, data: { status: "DONE", doneAt: new Date(), doneById: user.id } });
    await audit(tx, { userId: user.id, action: "DISCHARGED", entityType: "Admission", entityId: admissionId });
  }, TX);
}

export async function setBedStatus(user: SessionUser, bedId: string, status: "AVAILABLE" | "RESERVED" | "OUT_OF_SERVICE", note?: string) {
  return prisma.$transaction(async (tx) => {
    const bed = await tx.bed.findUniqueOrThrow({ where: { id: bedId } });
    if (bed.status === "OCCUPIED") throw new DomainError("The bed is occupied. Transfer or discharge the patient first.", "STATE");
    if (status === "AVAILABLE" && bed.status === "CLEANING") {
      await tx.handoffTask.updateMany({ where: { bedId, kind: "Clean bed", status: "OPEN" }, data: { status: "DONE", doneAt: new Date(), doneById: user.id } });
    }
    if ((status === "OUT_OF_SERVICE" || status === "RESERVED") && (!note || note.trim().length < 3)) throw new DomainError("Add a short note.", "VALIDATION");
    await tx.bed.update({ where: { id: bedId }, data: { status, statusAt: new Date(), statusNote: note?.trim() || null } });
    await audit(tx, { userId: user.id, action: status === "AVAILABLE" && bed.status === "CLEANING" ? "BED_CLEANED" : `BED_${status}`, entityType: "Bed", entityId: bedId, reason: note ?? null, details: { from: bed.status, label: bed.label } });
  });
}

export async function completeTask(user: SessionUser, taskId: string) {
  const t = await prisma.handoffTask.findUniqueOrThrow({ where: { id: taskId } });
  if (t.kind === "Clean bed" && t.bedId) return setBedStatus(user, t.bedId, "AVAILABLE");
  await prisma.handoffTask.update({ where: { id: taskId }, data: { status: "DONE", doneAt: new Date(), doneById: user.id } });
}

// ═══════════════════════════════════════════ overrides

export async function verifyManager(email: string, password: string) {
  const m = await verifyCredentials(email, password);
  return m && m.role === "ADMIN" ? m : null;
}
