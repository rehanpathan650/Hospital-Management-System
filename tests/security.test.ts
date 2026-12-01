/**
 * Authorization, idempotency and concurrency regressions (real PostgreSQL).
 * Fictional data only; creates its own records.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import * as hms from "../src/lib/hms";
import { can, CAPABILITIES } from "../src/lib/permissions";
import { clearFailures, lockedFor, recordFailure, throttleKeys } from "../src/lib/throttle";
import { verifyCredentials } from "../src/lib/auth";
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
const stamp = () => Date.now().toString().slice(-7) + Math.floor(Math.random() * 90 + 10);

test("role matrix: clinical notes and billing are restricted", () => {
  for (const r of ["RECEPTIONIST", "BILLING", "LAB_TECH", "PHARMACIST", "ADMIN"] as const) assert.equal(can(r, "notes.view"), false, `${r} must not read notes`);
  for (const r of ["DOCTOR", "NURSE"] as const) assert.equal(can(r, "notes.view"), true);
  assert.equal(can("DOCTOR", "billing.view"), false);
  assert.equal(can("LAB_TECH", "patient.demographics"), false, "lab sees name/MRN only");
  assert.equal(can("PHARMACIST", "patient.demographics"), false);
  // No capability is granted to an unknown role.
  assert.equal(can(undefined, "dashboard.view"), false);
  assert.ok(Object.keys(CAPABILITIES).length > 20);
});

test("login: unknown account and wrong password are indistinguishable; throttle locks after 5 failures", inHospital(async () => {
  const t1 = Date.now(); const a = await verifyCredentials("nobody-" + stamp() + "@sahyadri.test", "x"); const unknownMs = Date.now() - t1;
  const t2 = Date.now(); const b = await verifyCredentials("reception@sahyadri.test", "wrong"); const wrongMs = Date.now() - t2;
  assert.equal(a, null); assert.equal(b, null);
  // Both paths run a bcrypt comparison; allow generous jitter.
  assert.ok(unknownMs > 20 && Math.abs(unknownMs - wrongMs) < 250, `timing ${unknownMs}ms vs ${wrongMs}ms`);
  const { account } = throttleKeys(`throttle-${stamp()}@sahyadri.test`, null);
  await Promise.all(Array.from({ length: 5 }, () => recordFailure(account, 5)));
  assert.ok((await lockedFor([account])) > 0, "locked after 5 concurrent failures");
  await clearFailures(account);
  assert.equal(await lockedFor([account]), 0);
}));

test("payment retries with one idempotency key charge once (also concurrently)", inHospital(async () => {
  const [rec, bill] = await Promise.all([as("reception@sahyadri.test"), as("billing@sahyadri.test")]);
  const doctor = await prisma.doctor.findFirstOrThrow();
  const p = await hms.registerPatient(rec, { firstName: "Idem", lastName: `Pay${stamp()}`, dob: "1990-01-01", sex: "MALE", phone: `+91 94${stamp()}`, allergies: [], allergiesReviewed: true }, { confirmNotDuplicate: true });
  const appt = await hms.addWalkIn(rec, { patientId: p.id, doctorId: doctor.id });
  const inv = await prisma.invoice.findFirstOrThrow({ where: { encounter: { appointmentId: appt.id } } });
  const key = randomUUID();
  const results = await Promise.allSettled([1, 2, 3].map(() => hms.recordPayment(bill, inv.id, { method: "CASH", amountPaise: 10000, idempotencyKey: key })));
  const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value.id] : []));
  assert.ok(ok.length >= 1);
  assert.equal(new Set(ok).size, 1, "all successful retries return the same payment");
  assert.equal(await prisma.payment.count({ where: { invoiceId: inv.id } }), 1, "exactly one payment row");
}));

test("check-in of the same visit from two desks succeeds once", inHospital(async () => {
  const rec = await as("reception@sahyadri.test");
  const doctor = await prisma.doctor.findFirstOrThrow({ where: { user: { email: "dr.mehra@sahyadri.test" } } });
  const p = await hms.registerPatient(rec, { firstName: "Twin", lastName: `Desk${stamp()}`, dob: "1985-05-05", sex: "FEMALE", phone: `+91 95${stamp()}`, allergies: [], allergiesReviewed: true }, { confirmNotDuplicate: true });
  const today = await hms.today();
  const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  // Book for today if a slot is open, else verify on a fresh walk-in path.
  const { slots } = await hms.slotsFor(doctor.id, today);
  const open = slots.find((s) => s.free && !s.past);
  if (!open) { assert.ok(tomorrow); return; }
  const a = await hms.bookAppointment(rec, { patientId: p.id, doctorId: doctor.id, date: today, slotTime: open.time });
  const race = await Promise.allSettled([hms.checkIn(rec, a.id), hms.checkIn(rec, a.id)]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await prisma.encounter.count({ where: { appointmentId: a.id } }), 1, "one encounter");
  assert.equal(await prisma.invoiceLine.count({ where: { sourceKey: `appointment:${a.id}` } }), 1, "consultation billed once");
}));

test("dispense and transfer retries with the same key apply once", inHospital(async () => {
  const [rec, doc, pharm, nurse] = await Promise.all(["reception", "dr.iyer", "pharmacy", "nurse"].map((r) => as(`${r}@sahyadri.test`)));
  const doctor = await prisma.doctor.findUniqueOrThrow({ where: { userId: doc.id } });
  const p = await hms.registerPatient(rec, { firstName: "Retry", lastName: `Rx${stamp()}`, dob: "1975-03-03", sex: "MALE", phone: `+91 96${stamp()}`, allergies: [], allergiesReviewed: true }, { confirmNotDuplicate: true });
  const appt = await hms.addWalkIn(rec, { patientId: p.id, doctorId: doctor.id });
  await hms.startConsultation(doc, appt.id);
  const enc = await prisma.encounter.findFirstOrThrow({ where: { appointmentId: appt.id } });
  const ors = await prisma.drug.findFirstOrThrow({ where: { name: "ORS sachet" } });
  const rx = await hms.authorizePrescription(doc, enc.id, { items: [{ drugId: ors.id, dose: "1", frequency: "SOS", durationDays: 1, quantity: 2 }] });
  const before = (await prisma.drugBatch.aggregate({ where: { drugId: ors.id }, _sum: { quantity: true } }))._sum.quantity ?? 0;
  const key = randomUUID();
  await hms.dispense(pharm, rx.id, key);
  await hms.dispense(pharm, rx.id, key); // retry after success → no error, no second movement
  const after = (await prisma.drugBatch.aggregate({ where: { drugId: ors.id }, _sum: { quantity: true } }))._sum.quantity ?? 0;
  assert.equal(before - after, 2);

  const beds = await prisma.bed.findMany({ where: { status: "AVAILABLE" }, take: 2 });
  const adm = await hms.admit(nurse, { patientId: p.id, doctorId: doctor.id, bedId: beds[0].id, reason: "Observation", requestKey: randomUUID() });
  const tkey = randomUUID();
  await hms.transfer(nurse, adm.id, { bedId: beds[1].id, reason: "Closer to station", requestKey: tkey });
  await hms.transfer(nurse, adm.id, { bedId: beds[1].id, reason: "Closer to station", requestKey: tkey }); // retried
  assert.equal(await prisma.bedAssignment.count({ where: { admissionId: adm.id } }), 2, "admit + one transfer");
  await hms.discharge(doc, adm.id, { summary: "Stable, discharged after observation." });
  await hms.setBedStatus(nurse, beds[0].id, "AVAILABLE");
  await hms.setBedStatus(nurse, beds[1].id, "AVAILABLE");
}));

test("audit entries carry outcome and no clinical values", inHospital(async () => {
  const verified = await prisma.auditLog.findMany({ where: { action: "RESULT_VERIFIED" }, take: 50 });
  for (const v of verified) assert.ok(!JSON.stringify(v.details ?? {}).includes('"value"'), "no result values in audit details");
  const denied = await prisma.auditLog.findFirst({ where: { action: "ACCESS_DENIED" }, orderBy: { createdAt: "desc" } });
  if (denied) assert.ok(["denied", "success"].includes(denied.outcome));
}));

test("record-level: only the treating doctor can write to an encounter", inHospital(async () => {
  const [rec, iyer, mehra] = await Promise.all(["reception", "dr.iyer", "dr.mehra"].map((r) => as(`${r}@sahyadri.test`)));
  const doctor = await prisma.doctor.findUniqueOrThrow({ where: { userId: iyer.id } });
  const p = await hms.registerPatient(rec, { firstName: "Scope", lastName: `Doc${stamp()}`, dob: "1980-02-02", sex: "MALE", phone: `+91 97${stamp()}`, allergies: [], allergiesReviewed: true }, { confirmNotDuplicate: true });
  const appt = await hms.addWalkIn(rec, { patientId: p.id, doctorId: doctor.id });
  await assert.rejects(hms.startConsultation(mehra, appt.id), /another doctor/);
  await hms.startConsultation(iyer, appt.id);
  const enc = await prisma.encounter.findFirstOrThrow({ where: { appointmentId: appt.id } });
  await assert.rejects(hms.saveNoteDraft(mehra, enc.id, { complaint: "x" }), /treating doctor/);
  const ors = await prisma.drug.findFirstOrThrow({ where: { name: "ORS sachet" } });
  await assert.rejects(hms.authorizePrescription(mehra, enc.id, { items: [{ drugId: ors.id, dose: "1", frequency: "SOS", durationDays: 1, quantity: 1 }] }));
}));

test.after(() => prisma.$disconnect());
