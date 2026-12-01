/**
 * End-to-end workflow tests against the real service layer and PostgreSQL.
 * Run: npm test   (uses tsx with the react-server condition so "server-only" resolves)
 * Uses fictional data and cleans up nothing — run against the demo database only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as hms from "../src/lib/hms";
import { toActionError } from "../src/lib/errors";
import type { SessionUser } from "../src/lib/auth";

import { prisma } from "../src/lib/db";
import { tenant } from "../src/lib/tenant";

// Every test acts inside hospital 1 (the full demo); the isolating client applies, as in production.
let hospitalId: string | undefined;
const inHospital = (fn: () => Promise<void>) => async () => {
  hospitalId ??= (await tenant.platform(() => prisma.hospital.findUniqueOrThrow({ where: { slug: "sahyadri" } }))).id;
  await tenant.run(hospitalId, fn);
};
const as = async (email: string): Promise<SessionUser> => {
  const u = await prisma.user.findUniqueOrThrow({ where: { email }, include: { hospital: true } });
  return { id: u.id, email: u.email, name: u.name, role: u.role, hospitalId: u.hospitalId, hospitalSlug: u.hospital?.slug ?? null, hospitalName: u.hospital?.name ?? null };
};
const code = async (p: Promise<unknown>) => {
  try { await p; return "OK"; } catch (e) { return toActionError(e).code; }
};

test("OPD journey: register → book → walk-in → check in → vitals → sign → lab → verify → dispense → pay", inHospital(async () => {
  const [rec, doc, nurse, lab, pharm, bill] = await Promise.all(["reception", "dr.iyer", "nurse", "lab", "pharmacy", "billing"].map((r) => as(`${r}@sahyadri.test`)));
  const doctor = await prisma.doctor.findUniqueOrThrow({ where: { userId: doc.id } });
  const stamp = Date.now().toString().slice(-6);

  // Registration + duplicate warning
  const input = { firstName: "Testpatient", lastName: `Scenario${stamp}`, dob: "1990-01-01", sex: "FEMALE", phone: `+91 91${stamp}00`, allergies: ["Penicillin"], allergiesReviewed: true };
  const p = await hms.registerPatient(rec, input, { confirmNotDuplicate: false });
  assert.match(p.mrn, /^SCH-\d+$/);
  assert.equal(await code(hms.registerPatient(rec, input, { confirmNotDuplicate: false })), "POSSIBLE_DUPLICATE");

  // Slot booking + server-side conflict prevention (also concurrently)
  const today = await hms.today();
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  const { slots } = await hms.slotsFor(doctor.id, tomorrow);
  const free = slots.filter((s) => s.free && !s.past);
  assert.ok(free.length > 2, "doctor has open slots tomorrow");
  const other = await hms.registerPatient(rec, { ...input, firstName: "Otherpatient", phone: `+91 92${stamp}00` }, { confirmNotDuplicate: true });
  const race = await Promise.allSettled([
    hms.bookAppointment(rec, { patientId: p.id, doctorId: doctor.id, date: tomorrow, slotTime: free[0].time }),
    hms.bookAppointment(rec, { patientId: other.id, doctorId: doctor.id, date: tomorrow, slotTime: free[0].time }),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1, "exactly one booking wins the slot");
  assert.equal(toActionError((race.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).code, "SLOT_TAKEN");

  // Walk-in today → checked in with consultation billed
  const walk = await hms.addWalkIn(rec, { patientId: p.id, doctorId: doctor.id, reason: "Scenario test" });
  const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: walk.id }, include: { encounter: { include: { invoice: { include: { lines: true } } } } } });
  assert.equal(appt.status, "CHECKED_IN");
  const enc = appt.encounter!;
  assert.equal(enc.invoice!.lines[0].category, "CONSULTATION");

  await hms.recordVitals(nurse, enc.id, { temp: "38.2", pulse: 96, bpSystolic: 130, bpDiastolic: 85, spo2: 97 });
  await hms.startConsultation(doc, walk.id);
  await hms.saveNoteDraft(doc, enc.id, { complaint: "Fever", diagnosis: "" });
  await hms.signNote(doc, enc.id, { complaint: "Fever 2 days", history: "", examination: "Throat congested", diagnosis: "Viral fever", plan: "Rest" });
  // Signed note is immutable at the DB level unless amended
  assert.equal(await code(prisma.clinicalNote.update({ where: { encounterId: enc.id }, data: { diagnosis: "tampered" } })), "SIGNED");
  await hms.amendNote(doc, enc.id, { complaint: "Fever 2 days", diagnosis: "Viral fever with pharyngitis", plan: "Rest, fluids", reason: "Added exam finding" });
  assert.equal((await prisma.noteAmendment.count({ where: { note: { encounterId: enc.id } } })), 1);
  assert.ok(await prisma.auditLog.findFirst({ where: { action: "NOTE_AMENDED", userId: doc.id } }));

  // Lab: ordered → collected → processing → result → verified (then immutable)
  const cbc = await prisma.labTest.findFirstOrThrow({ where: { code: "CBC" } });
  await hms.orderLab(doc, enc.id, { testIds: [cbc.id] });
  const order = await prisma.labOrder.findFirstOrThrow({ where: { encounterId: enc.id } });
  assert.equal(await code(hms.labAdvance(lab, order.id, "verify")), "STATE");
  await hms.labAdvance(lab, order.id, "collect");
  await hms.labAdvance(lab, order.id, "process");
  await hms.labAdvance(lab, order.id, "result", { value: "11.2", flag: "LOW" });
  await hms.labAdvance(lab, order.id, "verify");
  assert.equal((await prisma.labOrder.findUniqueOrThrow({ where: { id: order.id } })).status, "VERIFIED");
  assert.equal(await code(prisma.labOrder.update({ where: { id: order.id }, data: { resultValue: "99" } })), "VERIFIED");

  // Pharmacy: authorised Rx → dispense once (FEFO, in-date only) → duplicate rejected
  const para = await prisma.drug.findFirstOrThrow({ where: { name: "Paracetamol" } });
  const before = await prisma.drugBatch.aggregate({ where: { drugId: para.id }, _sum: { quantity: true } });
  const rx = await hms.authorizePrescription(doc, enc.id, { items: [{ drugId: para.id, dose: "1 tab", frequency: "TDS", durationDays: 3, quantity: 9 }] });
  // Prescribing the same medicine twice in a visit (double submit) is rejected, even concurrently.
  const again = await Promise.allSettled([
    hms.authorizePrescription(doc, enc.id, { items: [{ drugId: para.id, dose: "1 tab", frequency: "TDS", durationDays: 3, quantity: 9 }] }),
    hms.authorizePrescription(doc, enc.id, { items: [{ drugId: para.id, dose: "1 tab", frequency: "TDS", durationDays: 3, quantity: 9 }] }),
  ]);
  assert.equal(again.filter((r) => r.status === "fulfilled").length, 0, "duplicate prescription rejected");
  const dup = await Promise.allSettled([hms.dispense(pharm, rx.id), hms.dispense(pharm, rx.id)]);
  assert.equal(dup.filter((r) => r.status === "fulfilled").length, 1, "dispensed exactly once");
  const after = await prisma.drugBatch.aggregate({ where: { drugId: para.id }, _sum: { quantity: true } });
  assert.equal((before._sum.quantity ?? 0) - (after._sum.quantity ?? 0), 9);
  // Stock can't go negative
  const batch = await prisma.drugBatch.findFirstOrThrow({ where: { drugId: para.id } });
  assert.equal(await code(prisma.drugBatch.update({ where: { id: batch.id }, data: { quantity: -1 } })), "STOCK");

  // Billing: partial → overpay rejected → settle
  const invId = enc.invoice!.id;
  const { summary } = await hms.invoiceWithSummary(invId);
  assert.ok(summary.balance > 0);
  await hms.recordPayment(bill, invId, { method: "CASH", amountPaise: 20000 });
  assert.equal(await code(hms.recordPayment(bill, invId, { method: "CASH", amountPaise: summary.balance })), "OVERPAY");
  await hms.recordPayment(bill, invId, { method: "UPI", amountPaise: summary.balance - 20000, reference: "UPI-TEST-1" });
  const settled = await hms.invoiceWithSummary(invId);
  assert.equal(settled.summary.balance, 0);
  assert.equal(settled.inv.status, "PAID");
  await hms.completeEncounter(doc, enc.id, { followUpDate: tomorrow, followUpNotes: "Review" });
}));

test("Inpatient journey: admit → conflicting allocation rejected → transfer → discharge → clean → available", inHospital(async () => {
  const [rec, doc, nurse] = await Promise.all(["reception", "dr.iyer", "nurse"].map((r) => as(`${r}@sahyadri.test`)));
  const doctor = await prisma.doctor.findUniqueOrThrow({ where: { userId: doc.id } });
  const stamp = Date.now().toString().slice(-6);
  const mk = (n: string) => hms.registerPatient(rec, { firstName: n, lastName: `Ward${stamp}`, dob: "1980-02-02", sex: "MALE", phone: `+91 93${stamp}${n.length}`, allergies: [], allergiesReviewed: true }, { confirmNotDuplicate: true });
  const [a, b] = [await mk("Alpha"), await mk("Bravo")];
  const free = await prisma.bed.findMany({ where: { status: "AVAILABLE" }, take: 2 });
  assert.equal(free.length, 2);

  // Two concurrent admissions to the same bed: exactly one succeeds.
  const race = await Promise.allSettled([
    hms.admit(nurse, { patientId: a.id, doctorId: doctor.id, bedId: free[0].id, reason: "Observation" }),
    hms.admit(nurse, { patientId: b.id, doctorId: doctor.id, bedId: free[0].id, reason: "Observation" }),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1, "one admission wins the bed");
  assert.equal(toActionError((race.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).code, "BED_TAKEN");
  const adm = (race.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ id: string }>).value;
  // Even bypassing the service, the DB refuses a second active assignment for the bed.
  const other = await prisma.admission.create({ data: { patientId: (await mk("Charlie")).id, doctorId: doctor.id, reason: "x" } });
  assert.equal(await code(prisma.bedAssignment.create({ data: { admissionId: other.id, bedId: free[0].id, assignedById: nurse.id } })), "BED_TAKEN");
  await prisma.admission.update({ where: { id: other.id }, data: { status: "DISCHARGED" } });

  await hms.transfer(nurse, adm.id, { bedId: free[1].id, reason: "Closer to nursing station" });
  assert.equal((await prisma.bed.findUniqueOrThrow({ where: { id: free[0].id } })).status, "CLEANING");
  assert.equal((await prisma.bed.findUniqueOrThrow({ where: { id: free[1].id } })).status, "OCCUPIED");

  await hms.discharge(doc, adm.id, { summary: "Stable, discharged home with advice." });
  assert.equal((await prisma.bed.findUniqueOrThrow({ where: { id: free[1].id } })).status, "CLEANING");
  const bedLines = await prisma.invoiceLine.count({ where: { category: "BED", invoice: { encounter: { admissionId: adm.id } } } });
  assert.equal(bedLines, 2, "both bed stays billed");

  await hms.setBedStatus(nurse, free[1].id, "AVAILABLE");
  assert.equal((await prisma.bed.findUniqueOrThrow({ where: { id: free[1].id } })).status, "AVAILABLE");
  assert.equal(await prisma.handoffTask.count({ where: { bedId: free[1].id, kind: "Clean bed", status: "OPEN" } }), 0);
  await hms.setBedStatus(nurse, free[0].id, "AVAILABLE");
}));

test.after(() => prisma.$disconnect());
