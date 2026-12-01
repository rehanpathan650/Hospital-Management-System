/**
 * Hospital isolation: one hospital must never read, change or delete another's records,
 * and nothing may run without a hospital. Real PostgreSQL, fictional data (two seeded demo hospitals).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";
import { tenant, TenantContextError } from "../src/lib/tenant";
import * as hms from "../src/lib/hms";
import * as platform from "../src/lib/platform";
import { verifyCredentials, type SessionUser } from "../src/lib/auth";

const ids = async () => tenant.platform(async () => {
  const [a, b] = await Promise.all(["sahyadri", "konkan"].map((slug) => prisma.hospital.findUniqueOrThrow({ where: { slug } })));
  return { A: a!.id, B: b!.id };
});
const stamp = () => Date.now().toString().slice(-7) + Math.floor(Math.random() * 90 + 10);

test("fails closed: no hospital context means no query at all", async () => {
  await assert.rejects(() => prisma.patient.findMany(), TenantContextError);
  await assert.rejects(() => prisma.invoice.count(), TenantContextError);
  await assert.rejects(() => prisma.patient.create({ data: { mrn: "X-1", firstName: "No", lastName: "Context", dob: new Date("1990-01-01"), sex: "OTHER", phone: "0" } }), TenantContextError);
  await assert.rejects(() => hms.patientIdsByPhone("90000"), TenantContextError);
});

test("reads return only the acting hospital's rows", async () => {
  const { A, B } = await ids();
  const [inB, totalB, inA] = await Promise.all([
    tenant.run(B, () => prisma.patient.findMany({ select: { hospitalId: true, mrn: true } })),
    tenant.platform(() => prisma.patient.count({ where: { hospitalId: B } })),
    tenant.run(A, () => prisma.patient.count()),
  ]);
  assert.ok(inB.length > 0 && inB.every((p) => p.hospitalId === B), "only hospital B patients");
  assert.equal(inB.length, totalB);
  assert.ok(inA > inB.length, "hospital A sees its own, larger list");
  // Relation filters and aggregates are scoped too.
  const doctorsB = await tenant.run(B, () => prisma.doctor.findMany({ include: { user: true } }));
  assert.ok(doctorsB.every((d) => d.user.email.endsWith("@konkan.test")));
});

test("another hospital's record cannot be read, changed or deleted by id", async () => {
  const { A, B } = await ids();
  const victim = await tenant.run(A, () => prisma.patient.findFirstOrThrow());
  await tenant.run(B, async () => {
    assert.equal(await prisma.patient.findUnique({ where: { id: victim.id } }), null);
    assert.equal(await prisma.patient.findFirst({ where: { mrn: victim.mrn } }), null);
    await assert.rejects(() => prisma.patient.update({ where: { id: victim.id }, data: { firstName: "Hacked" } }));
    await assert.rejects(() => prisma.patient.delete({ where: { id: victim.id } }));
    assert.equal((await prisma.patient.updateMany({ where: { id: victim.id }, data: { firstName: "Hacked" } })).count, 0);
    assert.equal((await prisma.patient.deleteMany({ where: { id: victim.id } })).count, 0);
    assert.deepEqual(await hms.patientIdsByPhone(victim.phone), [], "phone search stays inside the hospital");
  });
  const after = await tenant.run(A, () => prisma.patient.findUniqueOrThrow({ where: { id: victim.id } }));
  assert.equal(after.firstName, victim.firstName, "record untouched");
});

test("writes are stamped with the acting hospital, even if the caller names another", async () => {
  const { A, B } = await ids();
  const s = stamp();
  const p = await tenant.run(B, () => prisma.patient.create({ data: { hospitalId: A, mrn: `ISO-${s}`, firstName: "Iso", lastName: `Lation${s}`, dob: new Date("1990-01-01"), sex: "OTHER", phone: `+91 98${s}` } }));
  assert.equal(p.hospitalId, B, "hospitalId from the caller is ignored");
  // Nested creates are stamped as well.
  const rx = await tenant.run(B, async () => {
    const doc = await prisma.doctor.findFirstOrThrow();
    const drug = await prisma.drug.findFirstOrThrow();
    const enc = await prisma.encounter.create({ data: { patientId: p.id, doctorId: doc.id, type: "OPD" } });
    return prisma.prescription.create({ data: { encounterId: enc.id, patientId: p.id, prescriberId: doc.id, items: { create: [{ drugId: drug.id, dose: "1", frequency: "OD", durationDays: 1, quantity: 1 }] } }, include: { items: true } });
  });
  assert.equal(rx.hospitalId, B);
  assert.ok(rx.items.every((i) => i.hospitalId === B));
  // Updates cannot move a record to another hospital.
  await tenant.run(B, () => prisma.patient.update({ where: { id: p.id }, data: { hospitalId: A } as never }));
  assert.equal((await tenant.platform(() => prisma.patient.findUniqueOrThrow({ where: { id: p.id } }))).hospitalId, B);
});

test("identifiers are unique per hospital, not across hospitals", async () => {
  const { A, B } = await ids();
  const mrn = `DUP-${stamp()}`;
  const mk = () => prisma.patient.create({ data: { mrn, firstName: "Same", lastName: "Number", dob: new Date("1990-01-01"), sex: "OTHER", phone: "+91 90000 00000" } });
  await tenant.run(A, mk);
  await tenant.run(B, mk); // same MRN in another hospital is fine
  await assert.rejects(() => tenant.run(B, mk)); // but not twice in one hospital
});

test("the database itself refuses a row with no hospital", async () => {
  await assert.rejects(
    () => prisma.$executeRawUnsafe(`INSERT INTO "Department" ("id","code","name") VALUES ('dept-no-hospital','NOH','No hospital')`),
    /app\.hospital_id|hospitalId|null/i,
  );
});

test("platform: new hospital starts empty and separate; suspension blocks sign-in", async () => {
  const owner = await tenant.platform(() => prisma.user.findFirstOrThrow({ where: { role: "SUPER_ADMIN" } }));
  const actor: SessionUser = { id: owner.id, email: owner.email, name: owner.name, role: owner.role, hospitalId: null, hospitalSlug: null, hospitalName: null };
  const s = stamp();
  const created = await platform.createHospital(actor, { name: `Test Valley Hospital ${s}`, slug: `test-valley-${s}`, adminName: "Test Admin", adminEmail: `admin-${s}@valley.test` });
  const h = await tenant.platform(() => prisma.hospital.findUniqueOrThrow({ where: { slug: created.slug } }));
  await tenant.run(h.id, async () => {
    assert.equal(await prisma.patient.count(), 0, "starts with no patients");
    assert.equal(await prisma.user.count(), 1, "only its own administrator");
    assert.equal((await prisma.facilitySettings.findFirstOrThrow()).name, `Test Valley Hospital ${s}`);
  });
  // Email belongs to one account platform-wide.
  await assert.rejects(() => platform.createHospital(actor, { name: "Another", slug: `another-${s}`, adminName: "X Y", adminEmail: `admin-${s}@valley.test` }), /already has an account/);
  // Reserved and malformed addresses are refused.
  await assert.rejects(() => platform.createHospital(actor, { name: "Reserved", slug: "platform", adminName: "X Y", adminEmail: `r-${s}@valley.test` }));

  // Sign-in works while active and stops when suspended.
  const pw = `Valley-${s}-correct-horse`;
  await tenant.platform(() => prisma.user.update({ where: { email: created.adminEmail }, data: { passwordHash: bcrypt.hashSync(pw, 4) } }));
  assert.ok(await verifyCredentials(created.adminEmail, pw));
  await platform.setHospitalStatus(actor, h.id, "SUSPENDED", "Test suspension");
  assert.equal(await verifyCredentials(created.adminEmail, pw), null);
  await platform.setHospitalStatus(actor, h.id, "ACTIVE", "");
  assert.ok(await verifyCredentials(created.adminEmail, pw));
});

test("platform usage analytics count one hospital only and carry no records", async () => {
  const { A, B } = await ids();
  const u = await platform.hospitalUsage("konkan");
  assert.ok(u);
  assert.equal(u.patients, await tenant.run(B, () => prisma.patient.count()));
  assert.notEqual(u.patients, await tenant.run(A, () => prisma.patient.count()));
  // Only numbers and labels: no names, phone numbers or MRNs anywhere in the payload.
  const json = JSON.stringify(u);
  const someone = await tenant.run(B, () => prisma.patient.findFirstOrThrow());
  for (const v of [someone.firstName, someone.lastName, someone.mrn, someone.phone]) assert.ok(!json.includes(v), `usage leaks ${v}`);
});
