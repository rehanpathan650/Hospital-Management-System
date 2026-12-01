/* Fictional demo data: a platform owner and two hospitals. No real people or records. */
import type { Prisma, AppointmentStatus, LabStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { generatePassword, writeCredentialsFile } from "../src/lib/passwords";
import { addDays, fromISO, hotelToday } from "../src/lib/dates";
import { taxFor } from "../src/lib/money";

// The isolating client: everything created inside tenant.run(...) is stamped with that hospital.
import { prisma } from "../src/lib/db";
import { tenant } from "../src/lib/tenant";
const TZ = "Asia/Kolkata";
const T = hotelToday(TZ);
const rs = (r: number) => r * 100;
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`);
const nowIST = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
const nowMin = Number(nowIST.slice(0, 2)) * 60 + Number(nowIST.slice(3));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const minsAgo = (m: number) => new Date(Date.now() - m * 60_000);

let mrn = 100000, inv = 5000, rcp = 8000;

type Issued = { email: string; name: string; role: string; password: string }[];
/** Every account gets its own random temporary password, written only to the git-ignored credentials file. */
const accounts = (issued: Issued) => async (email: string, name: string, role: Prisma.UserCreateInput["role"]) => {
  const password = generatePassword();
  issued.push({ email, name, role, password });
  return prisma.user.create({ data: { email, name, role, passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true } });
};

/** Hospital 1: the full demo, a busy day in OPD, wards, lab, pharmacy and billing. */
async function seedSahyadri(issued: Issued) {
  await prisma.facilitySettings.create({ data: { name: "Sahyadri Community Hospital", address: "21 Tilak Road, Sadashiv Peth, Pune 411030 (fictional)", phone: "+91 20 5550 0100", email: "frontdesk@sahyadri.example", gstin: "27AAAAS0000A1Z5", registrationNo: "MH/PMC/HOSP/0000 (demo)" } });

  const mk = accounts(issued);
  const admin = await mk("admin@sahyadri.test", "Rekha Kulkarni", "ADMIN");
  const reception = await mk("reception@sahyadri.test", "Sameer Joshi", "RECEPTIONIST");
  const nurse = await mk("nurse@sahyadri.test", "Sr. Anita D'Souza", "NURSE");
  const labU = await mk("lab@sahyadri.test", "Prakash Shinde", "LAB_TECH");
  const pharm = await mk("pharmacy@sahyadri.test", "Farah Qureshi", "PHARMACIST");
  const billU = await mk("billing@sahyadri.test", "Nikhil Bhosale", "BILLING");

  const dept = {
    GM: await prisma.department.create({ data: { code: "GM", name: "General Medicine" } }),
    PED: await prisma.department.create({ data: { code: "PED", name: "Paediatrics" } }),
    ORT: await prisma.department.create({ data: { code: "ORT", name: "Orthopaedics" } }),
    ENT: await prisma.department.create({ data: { code: "ENT", name: "ENT" } }),
  };
  async function doctor(email: string, name: string, d: keyof typeof dept, room: string, fee: number, sessions: [string, string][]) {
    const u = await mk(email, name, "DOCTOR");
    const doc = await prisma.doctor.create({ data: { userId: u.id, departmentId: dept[d].id, room, consultationFee: rs(fee), qualification: "MBBS, MD", slotMinutes: 15 } });
    for (let wd = 1; wd <= 6; wd++) for (const [s, e] of sessions) await prisma.doctorSchedule.create({ data: { doctorId: doc.id, weekday: wd, startTime: s, endTime: e } });
    return { ...doc, user: u };
  }
  const drIyer = await doctor("dr.iyer@sahyadri.test", "Dr. Kavitha Iyer", "GM", "OPD 3", 500, [["08:00", "13:00"], ["14:00", "21:00"]]);
  const drMehra = await doctor("dr.mehra@sahyadri.test", "Dr. Arvind Mehra", "GM", "OPD 4", 500, [["09:00", "13:00"], ["16:00", "21:00"]]);
  const drKapoor = await doctor("dr.kapoor@sahyadri.test", "Dr. Neha Kapoor", "PED", "OPD 7", 600, [["09:00", "14:00"], ["17:00", "21:00"]]);
  const drPinto = await doctor("dr.pinto@sahyadri.test", "Dr. Joel Pinto", "ORT", "OPD 9", 700, [["10:00", "14:00"], ["15:00", "20:00"]]);
  await doctor("dr.rao@sahyadri.test", "Dr. Sunita Rao", "ENT", "OPD 11", 600, [["09:30", "13:30"]]);

  // ---------- patients (fictional)
  const P = [
    ["Aarav", "Deshmukh", "1988-04-12", "MALE", "+91 90000 10001", ["Penicillin"]],
    ["Meenakshi", "Venkataraghavan-Subramanian", "1956-09-03", "FEMALE", "+91 90000 10002", ["Sulfa drugs", "Latex"]],
    ["Rohan", "Patwardhan", "1995-01-27", "MALE", "+91 90000 10003", []],
    ["Fatima", "Shaikh", "1979-11-15", "FEMALE", "+91 90000 10004", []],
    ["Ishaan", "Gokhale", "2019-06-08", "MALE", "+91 90000 10005", ["Peanuts"]],
    ["Lakshmi", "Narayanaswamy", "1949-02-20", "FEMALE", "+91 90000 10006", []],
    ["Tenzin", "Dorje", "1990-07-30", "MALE", "+91 90000 10007", []],
    ["Priya", "Chandrasekharan", "1984-12-02", "FEMALE", "+91 90000 10008", ["Ibuprofen"]],
    ["Kabir", "Malhotra", "2001-03-19", "MALE", "+91 90000 10009", []],
    ["Sneha", "Wagh", "1992-08-25", "FEMALE", "+91 90000 10010", []],
    ["Joseph", "Kuriakose", "1967-05-11", "MALE", "+91 90000 10011", []],
    ["Ananya", "Bhattacharya", "2015-10-14", "FEMALE", "+91 90000 10012", []],
    ["Gurpreet", "Singh Sandhu", "1975-01-05", "MALE", "+91 90000 10013", ["Aspirin"]],
    ["Zoya", "Mirza", "1999-09-09", "FEMALE", "+91 90000 10014", []],
    ["Vikram", "Rathod", "1970-04-01", "MALE", "+91 90000 10015", []],
    ["Shreya", "Kulkarni", "1987-06-16", "FEMALE", "+91 90000 10016", []],
    ["Devendra", "Thakur", "1958-03-28", "MALE", "+91 90000 10017", []],
    ["Maria", "Fernandes", "1993-02-11", "FEMALE", "+91 90000 10018", []],
    ["Arjun", "Pillai", "2010-12-30", "MALE", "+91 90000 10019", []],
    ["Hema", "Joglekar", "1962-07-07", "FEMALE", "+91 90000 10020", ["Codeine"]],
    ["Omkar", "Sawant", "1983-05-23", "MALE", "+91 90000 10021", []],
    ["Nandini", "Raghunathan", "1977-08-18", "FEMALE", "+91 90000 10022", []],
  ] as const;
  const pts: { id: string; first: string }[] = [];
  for (const [i, [f, l, dob, sex, phone, allergies]] of P.entries()) {
    const p = await prisma.patient.create({ data: { mrn: `SCH-${++mrn}`, firstName: f, lastName: l, dob: fromISO(dob), sex, phone, allergies: [...allergies], allergiesReviewed: i % 5 !== 3, bloodGroup: ["O+", "B+", "A+", "AB+", "O-"][i % 5], address: `Flat ${10 + i}, Demo Housing Society, Pune`, emergencyName: "Family contact (demo)", emergencyPhone: "+91 90000 19999", createdAt: minsAgo(60 * 24 * (120 - i * 3)) } });
    pts.push({ id: p.id, first: f });
  }

  // ---------- catalog
  const tests = {
    CBC: await prisma.labTest.create({ data: { code: "CBC", name: "Complete blood count — Haemoglobin", sampleType: "Blood (EDTA)", unit: "g/dL", refRange: "12.0–16.0", price: rs(350) } }),
    FBS: await prisma.labTest.create({ data: { code: "FBS", name: "Fasting blood sugar", sampleType: "Blood (fluoride)", unit: "mg/dL", refRange: "70–100", price: rs(120) } }),
    HBA1C: await prisma.labTest.create({ data: { code: "HBA1C", name: "HbA1c", sampleType: "Blood (EDTA)", unit: "%", refRange: "4.0–5.6", price: rs(550) } }),
    CRP: await prisma.labTest.create({ data: { code: "CRP", name: "C-reactive protein", sampleType: "Serum", unit: "mg/L", refRange: "0–5", price: rs(450) } }),
    CREAT: await prisma.labTest.create({ data: { code: "CREAT", name: "Serum creatinine", sampleType: "Serum", unit: "mg/dL", refRange: "0.6–1.2", price: rs(250) } }),
    TSH: await prisma.labTest.create({ data: { code: "TSH", name: "TSH", sampleType: "Serum", unit: "mIU/L", refRange: "0.4–4.0", price: rs(400) } }),
    URINE: await prisma.labTest.create({ data: { code: "URINE", name: "Urine routine — pus cells", sampleType: "Urine", unit: "/hpf", refRange: "0–5", price: rs(150) } }),
  };
  const drug = async (name: string, form: string, strength: string, price: number, batches: [string, string, number][]) => {
    const d = await prisma.drug.create({ data: { name, form, strength, unitPrice: Math.round(price * 100), taxBps: 1200 } });
    for (const [b, exp, q] of batches) await prisma.drugBatch.create({ data: { drugId: d.id, batchNo: b, expiry: fromISO(exp), quantity: q } });
    return d;
  };
  const D = {
    para: await drug("Paracetamol", "tablet", "500 mg", 1.5, [["PCM2401", addDays(T, 40), 120], ["PCM2409", addDays(T, 400), 600]]),
    amox: await drug("Amoxicillin", "capsule", "500 mg", 6, [["AMX2403", addDays(T, 300), 200]]),
    azith: await drug("Azithromycin", "tablet", "500 mg", 22, [["AZI2312", addDays(T, -5), 30], ["AZI2406", addDays(T, 250), 40]]),
    metf: await drug("Metformin", "tablet", "500 mg", 2, [["MET2402", addDays(T, 500), 900]]),
    amlo: await drug("Amlodipine", "tablet", "5 mg", 3, [["AML2401", addDays(T, 380), 400]]),
    panto: await drug("Pantoprazole", "tablet", "40 mg", 5, [["PAN2405", addDays(T, 210), 300]]),
    cetz: await drug("Cetirizine", "tablet", "10 mg", 1.2, [["CTZ2402", addDays(T, 30), 25]]),
    ors: await drug("ORS sachet", "sachet", "21 g", 18, [["ORS2404", addDays(T, 600), 150]]),
    salb: await drug("Salbutamol syrup", "syrup", "2 mg/5 mL", 65, [["SAL2403", addDays(T, 180), 18]]),
    diclo: await drug("Diclofenac gel", "gel", "1% 30 g", 95, [["DCG2402", addDays(T, 220), 60]]),
  };

  // ---------- helpers
  const audit = (userId: string, action: string, entityType: string, entityId: string, createdAt: Date, extra: Partial<Prisma.AuditLogCreateInput> = {}) =>
    prisma.auditLog.create({ data: { userId, action, entityType, entityId, createdAt, ...extra } as Prisma.AuditLogUncheckedCreateInput });
  async function invoiceFor(patientId: string, encounterId: string, createdAt: Date) {
    return prisma.invoice.create({ data: { number: `INV-${++inv}`, patientId, encounterId, createdAt } });
  }
  async function line(invoiceId: string, c: { category: Prisma.InvoiceLineCreateInput["category"]; description: string; quantity?: number; unitPrice: number; taxBps?: number; sourceKey?: string; createdAt?: Date }) {
    const q = c.quantity ?? 1, amount = q * c.unitPrice, bps = c.taxBps ?? 0;
    return prisma.invoiceLine.create({ data: { invoiceId, category: c.category, description: c.description, quantity: q, unitPrice: c.unitPrice, taxBps: bps, amount, taxAmount: taxFor(amount, bps), sourceKey: c.sourceKey, createdAt: c.createdAt } });
  }
  async function pay(invoiceId: string, amount: number, method: Prisma.PaymentCreateInput["method"], createdAt: Date, reference?: string) {
    return prisma.payment.create({ data: { invoiceId, amount, method, reference, receiptNumber: `RCP-${++rcp}`, receivedById: billU.id, createdAt } });
  }
  async function balanceOf(invoiceId: string) {
    const i = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { lines: true, payments: true } });
    const total = i.lines.filter((l) => !l.void).reduce((a, l) => a + l.amount + l.taxAmount, 0);
    const paid = i.payments.reduce((a, p) => a + (p.kind === "PAYMENT" ? p.amount : -p.amount), 0);
    return total - paid;
  }
  async function settle(invoiceId: string, createdAt: Date) {
    const b = await balanceOf(invoiceId);
    if (b > 0) await pay(invoiceId, b, "UPI", createdAt, `UPI${Math.floor(100000000 + Math.random() * 899999999)}`);
    await prisma.invoice.update({ where: { id: invoiceId }, data: { status: "PAID" } });
  }

  type Doc = typeof drIyer;
  async function pastVisit(o: { p: number; doc: Doc; daysAgo: number; complaint: string; diagnosis: string; plan: string; labs?: [keyof typeof tests, string, string | null][]; rx?: [keyof typeof D, string, string, number, number][] }) {
    const date = addDays(T, -o.daysAgo);
    const start = at(date, "10:15");
    const appt = await prisma.appointment.create({ data: { patientId: pts[o.p].id, doctorId: o.doc.id, date: fromISO(date), slotTime: "10:15", token: 4, type: "SCHEDULED", status: "COMPLETED", reason: o.complaint, checkedInAt: at(date, "10:05"), calledAt: start, completedAt: at(date, "10:35"), createdAt: at(addDays(date, -2), "12:00") } });
    const enc = await prisma.encounter.create({ data: { patientId: pts[o.p].id, doctorId: o.doc.id, appointmentId: appt.id, type: "OPD", status: "CLOSED", startedAt: at(date, "10:05"), closedAt: at(date, "10:35"), followUpDate: fromISO(addDays(date, 14)), followUpNotes: "Review with reports" } });
    await prisma.vitals.create({ data: { patientId: pts[o.p].id, encounterId: enc.id, recordedById: nurse.id, recordedAt: at(date, "10:08"), tempDeciC: 372 + (o.p % 6), pulse: 78 + o.p, bpSystolic: 128 + o.p, bpDiastolic: 82, respRate: 16, spo2: 98, weightG: 62000 + o.p * 1100, heightCm: 165 } });
    await prisma.clinicalNote.create({ data: { encounterId: enc.id, authorId: o.doc.userId, status: "SIGNED", complaint: o.complaint, history: "History recorded for demo purposes.", examination: "Conscious, oriented. Chest clear. Abdomen soft.", diagnosis: o.diagnosis, plan: o.plan, signedAt: at(date, "10:33"), signedById: o.doc.userId, createdAt: start } });
    const invc = await invoiceFor(pts[o.p].id, enc.id, at(date, "10:05"));
    await line(invc.id, { category: "CONSULTATION", description: `OPD consultation — ${o.doc.user.name}`, unitPrice: o.doc.consultationFee, sourceKey: `appointment:${appt.id}`, createdAt: at(date, "10:05") });
    for (const [k, value, flag] of o.labs ?? []) {
      const lo = await prisma.labOrder.create({ data: { encounterId: enc.id, patientId: pts[o.p].id, testId: tests[k].id, orderedById: o.doc.userId, status: "VERIFIED", orderedAt: at(date, "10:30"), collectedAt: at(date, "10:50"), collectedById: labU.id, processingAt: at(date, "11:20"), resultValue: value, resultUnit: tests[k].unit, refRange: tests[k].refRange, flag, resultEnteredById: labU.id, resultEnteredAt: at(date, "13:00"), verifiedAt: at(date, "13:10"), verifiedById: labU.id } });
      await line(invc.id, { category: "LAB", description: `Lab — ${tests[k].name}`, unitPrice: tests[k].price, sourceKey: `lab:${lo.id}` });
    }
    if (o.rx?.length) {
      const rx = await prisma.prescription.create({ data: { encounterId: enc.id, patientId: pts[o.p].id, prescriberId: o.doc.id, status: "DISPENSED", authorizedAt: at(date, "10:32"), items: { create: o.rx.map(([d, dose, freq, days, qty]) => ({ drugId: D[d].id, dose, frequency: freq, durationDays: days, quantity: qty })) } }, include: { items: true } });
      const disp = await prisma.dispensation.create({ data: { prescriptionId: rx.id, dispensedById: pharm.id, createdAt: at(date, "11:00") } });
      for (const it of rx.items) {
        const b = await prisma.drugBatch.findFirstOrThrow({ where: { drugId: it.drugId, expiry: { gt: fromISO(T) } }, orderBy: { expiry: "desc" } });
        await prisma.dispenseLine.create({ data: { dispensationId: disp.id, itemId: it.id, batchId: b.id, quantity: it.quantity } });
        const dd = Object.values(D).find((x) => x.id === it.drugId)!;
        await line(invc.id, { category: "PHARMACY", description: `${dd.name} ${dd.strength} ${dd.form}`, quantity: it.quantity, unitPrice: dd.unitPrice, taxBps: dd.taxBps, sourceKey: `dispense:${it.id}` });
      }
    }
    await settle(invc.id, at(date, "11:05"));
    await audit(o.doc.userId, "NOTE_SIGNED", "ClinicalNote", enc.id, at(date, "10:33"));
    return enc;
  }

  // ---------- history (for "review previous visit")
  await pastVisit({ p: 1, doc: drIyer, daysAgo: 42, complaint: "Increased thirst, fatigue for 3 weeks", diagnosis: "Type 2 diabetes mellitus — newly diagnosed", plan: "Start metformin 500 mg BD. Diet counselling. Repeat HbA1c in 3 months.", labs: [["FBS", "164", "HIGH"], ["HBA1C", "8.1", "HIGH"], ["CREAT", "0.9", null]], rx: [["metf", "1 tab", "BD", 30, 60]] });
  await pastVisit({ p: 1, doc: drIyer, daysAgo: 14, complaint: "Diabetes follow-up", diagnosis: "Type 2 diabetes mellitus — improving control; Hypertension stage 1", plan: "Continue metformin. Start amlodipine 5 mg OD. Home BP log.", labs: [["FBS", "128", "HIGH"]], rx: [["metf", "1 tab", "BD", 30, 60], ["amlo", "1 tab", "OD", 30, 30]] });
  await pastVisit({ p: 0, doc: drMehra, daysAgo: 60, complaint: "Sore throat, fever 2 days", diagnosis: "Acute viral pharyngitis", plan: "Symptomatic care. Paracetamol SOS. Avoid penicillins (allergy).", rx: [["para", "1 tab", "SOS", 3, 6]] });
  await pastVisit({ p: 4, doc: drKapoor, daysAgo: 21, complaint: "Wheeze and cough at night", diagnosis: "Reactive airway disease", plan: "Salbutamol syrup. Review in 2 weeks.", rx: [["salb", "5 mL", "TDS", 5, 1]] });
  await pastVisit({ p: 10, doc: drPinto, daysAgo: 30, complaint: "Right knee pain on stairs", diagnosis: "Osteoarthritis right knee, grade 2", plan: "Diclofenac gel, quadriceps strengthening, weight loss.", rx: [["diclo", "Apply", "TDS", 15, 1]] });

  // ---------- today's OPD
  const tokens = new Map<string, number>();
  const nextToken = (docId: string) => { const n = (tokens.get(docId) ?? 0) + 1; tokens.set(docId, n); return n; };
  async function todayVisit(o: { p: number; doc: Doc; slot?: string; status: AppointmentStatus; arrivedMinsAgo?: number; calledMinsAgo?: number; reason: string; walkIn?: boolean; vitals?: boolean; note?: "DRAFT" | "SIGNED"; diagnosis?: string; labs?: [keyof typeof tests, LabStatus, string | null, string | null][]; rx?: [keyof typeof D, string, string, number, number][]; paid?: "partial" | "full"; cancelReason?: string }) {
    const token = nextToken(o.doc.id);
    const checkedInAt = o.arrivedMinsAgo !== undefined ? minsAgo(o.arrivedMinsAgo) : null;
    const appt = await prisma.appointment.create({ data: { patientId: pts[o.p].id, doctorId: o.doc.id, date: fromISO(T), slotTime: o.walkIn ? null : o.slot, token, type: o.walkIn ? "WALK_IN" : "SCHEDULED", status: o.status, reason: o.reason, checkedInAt, calledAt: o.calledMinsAgo !== undefined ? minsAgo(o.calledMinsAgo) : null, completedAt: o.status === "COMPLETED" ? minsAgo(5) : null, cancelReason: o.cancelReason, createdAt: o.walkIn ? checkedInAt ?? new Date() : at(addDays(T, -3), "11:00") } });
    if (!checkedInAt) return appt;
    const enc = await prisma.encounter.create({ data: { patientId: pts[o.p].id, doctorId: o.doc.id, appointmentId: appt.id, type: "OPD", status: o.status === "COMPLETED" ? "CLOSED" : "OPEN", startedAt: checkedInAt, closedAt: o.status === "COMPLETED" ? minsAgo(5) : null, followUpDate: o.status === "COMPLETED" ? fromISO(addDays(T, 10)) : null } });
    const invc = await invoiceFor(pts[o.p].id, enc.id, checkedInAt);
    await line(invc.id, { category: "CONSULTATION", description: `OPD consultation — ${o.doc.user.name}`, unitPrice: o.doc.consultationFee, sourceKey: `appointment:${appt.id}`, createdAt: checkedInAt });
    await audit(reception.id, "CHECKED_IN", "Appointment", appt.id, checkedInAt);
    if (o.vitals) await prisma.vitals.create({ data: { patientId: pts[o.p].id, encounterId: enc.id, recordedById: nurse.id, recordedAt: new Date(checkedInAt.getTime() + 4 * 60000), tempDeciC: o.p === 6 ? 386 : 369, pulse: o.p === 6 ? 112 : 84, bpSystolic: o.p === 13 ? 168 : 124, bpDiastolic: o.p === 13 ? 98 : 80, respRate: 18, spo2: o.p === 6 ? 93 : 98, weightG: 58000 + o.p * 900, heightCm: 162 } });
    if (o.note) await prisma.clinicalNote.create({ data: { encounterId: enc.id, authorId: o.doc.userId, status: o.note, complaint: o.reason, history: "Onset and course documented (demo).", examination: "Vitals reviewed. Systemic exam documented (demo).", diagnosis: o.diagnosis ?? "", plan: o.note === "SIGNED" ? "Medication as prescribed. Review with reports." : "", signedAt: o.note === "SIGNED" ? minsAgo(12) : null, signedById: o.note === "SIGNED" ? o.doc.userId : null } });
    for (const [k, st, value, flag] of o.labs ?? []) {
      const lo = await prisma.labOrder.create({ data: { encounterId: enc.id, patientId: pts[o.p].id, testId: tests[k].id, orderedById: o.doc.userId, status: st, priority: k === "CRP" ? "Urgent" : "Routine", orderedAt: minsAgo(40), collectedAt: st !== "ORDERED" ? minsAgo(30) : null, collectedById: st !== "ORDERED" ? labU.id : null, processingAt: st === "PROCESSING" || st === "VERIFIED" ? minsAgo(20) : null, resultValue: value, resultUnit: tests[k].unit, refRange: tests[k].refRange, flag, resultEnteredById: value ? labU.id : null, resultEnteredAt: value ? minsAgo(10) : null, verifiedAt: st === "VERIFIED" ? minsAgo(8) : null, verifiedById: st === "VERIFIED" ? labU.id : null } });
      await line(invc.id, { category: "LAB", description: `Lab — ${tests[k].name}`, unitPrice: tests[k].price, sourceKey: `lab:${lo.id}` });
      if (st === "VERIFIED") await audit(labU.id, "RESULT_VERIFIED", "LabOrder", lo.id, minsAgo(8), { details: { test: k, flagged: !!flag } });
    }
    if (o.rx?.length) await prisma.prescription.create({ data: { encounterId: enc.id, patientId: pts[o.p].id, prescriberId: o.doc.id, status: "AUTHORIZED", authorizedAt: minsAgo(10), items: { create: o.rx.map(([d, dose, freq, days, qty]) => ({ drugId: D[d].id, dose, frequency: freq, durationDays: days, quantity: qty })) } } });
    if (o.paid === "partial") await pay(invc.id, rs(300), "CASH", minsAgo(3));
    if (o.paid === "full") await settle(invc.id, minsAgo(3));
    return appt;
  }

  // Slots relative to now so states look right whenever the seed runs.
  // Slots relative to "now", clamped to clinic hours; never reuse a slot (early-morning runs would otherwise collide).
  const usedSlots = new Set<number>();
  const slotAt = (offsetMin: number, start = 8 * 60) => {
    let m = Math.min(20 * 60 + 45, Math.max(start, Math.floor((nowMin + offsetMin) / 15) * 15));
    while (usedSlots.has(m)) m += 15;
    usedSlots.add(m);
    return hhmm(m);
  };
  // Dr. Iyer (General Medicine)
  await todayVisit({ p: 2, doc: drIyer, slot: slotAt(-90), status: "COMPLETED", arrivedMinsAgo: 95, calledMinsAgo: 70, reason: "Fever and body ache", vitals: true, note: "SIGNED", diagnosis: "Acute febrile illness — likely viral", labs: [["CBC", "VERIFIED", "13.2", null], ["CRP", "VERIFIED", "18", "HIGH"]], rx: [["para", "1 tab", "TDS", 3, 9]], paid: "partial" });
  await todayVisit({ p: 13, doc: drIyer, slot: slotAt(-45), status: "IN_CONSULTATION", arrivedMinsAgo: 50, calledMinsAgo: 6, reason: "Headache, high BP at home", vitals: true, note: "DRAFT", diagnosis: "" });
  await todayVisit({ p: 6, doc: drIyer, slot: slotAt(-30), status: "CHECKED_IN", arrivedMinsAgo: 38, reason: "Cough with fever 4 days", vitals: true });
  await todayVisit({ p: 1, doc: drIyer, slot: slotAt(-15), status: "CHECKED_IN", arrivedMinsAgo: 12, reason: "Diabetes follow-up" });
  await todayVisit({ p: 14, doc: drIyer, status: "CHECKED_IN", arrivedMinsAgo: 7, reason: "Acidity after meals", walkIn: true });
  await todayVisit({ p: 15, doc: drIyer, slot: slotAt(-60), status: "BOOKED", reason: "Thyroid review" }); // late / no-show candidate
  await todayVisit({ p: 16, doc: drIyer, slot: slotAt(30), status: "BOOKED", reason: "BP review" });
  await todayVisit({ p: 17, doc: drIyer, slot: slotAt(60), status: "BOOKED", reason: "Annual check-up" });
  await todayVisit({ p: 20, doc: drIyer, slot: slotAt(90), status: "CANCELLED", reason: "Back pain", cancelReason: "Patient called to cancel" });
  // Dr. Mehra
  await todayVisit({ p: 0, doc: drMehra, slot: slotAt(-120, 9 * 60), status: "COMPLETED", arrivedMinsAgo: 125, calledMinsAgo: 110, reason: "Skin rash", vitals: true, note: "SIGNED", diagnosis: "Urticaria", rx: [["cetz", "1 tab", "HS", 5, 5]], paid: "full" });
  await todayVisit({ p: 3, doc: drMehra, slot: slotAt(-20, 9 * 60), status: "CHECKED_IN", arrivedMinsAgo: 22, reason: "Recurrent burning micturition", vitals: true, note: "DRAFT", diagnosis: "", labs: [["URINE", "SAMPLE_COLLECTED", null, null]] });
  await todayVisit({ p: 21, doc: drMehra, slot: slotAt(45, 9 * 60), status: "BOOKED", reason: "Fatigue" });
  // Dr. Kapoor (Paediatrics)
  await todayVisit({ p: 4, doc: drKapoor, slot: slotAt(-60, 9 * 60), status: "COMPLETED", arrivedMinsAgo: 65, calledMinsAgo: 50, reason: "Wheeze follow-up", vitals: true, note: "SIGNED", diagnosis: "Reactive airway disease — controlled", labs: [["CBC", "PROCESSING", "11.4", "LOW"]], rx: [["salb", "5 mL", "TDS", 5, 1], ["ors", "1 sachet", "SOS", 3, 4]] });
  await todayVisit({ p: 11, doc: drKapoor, status: "CHECKED_IN", arrivedMinsAgo: 18, reason: "Loose stools since morning", walkIn: true, vitals: true });
  await todayVisit({ p: 18, doc: drKapoor, slot: slotAt(30, 9 * 60), status: "BOOKED", reason: "Vaccination advice" });
  // Dr. Pinto (Orthopaedics)
  await todayVisit({ p: 10, doc: drPinto, slot: slotAt(-30, 10 * 60), status: "CHECKED_IN", arrivedMinsAgo: 41, reason: "Knee pain review", vitals: true, labs: [["CREAT", "ORDERED", null, null]] });
  await todayVisit({ p: 8, doc: drPinto, slot: slotAt(15, 10 * 60), status: "BOOKED", reason: "Ankle sprain" });
  await todayVisit({ p: 9, doc: drPinto, slot: slotAt(-75, 10 * 60), status: "NO_SHOW", reason: "Shoulder pain", cancelReason: "Did not arrive" });

  // ---------- wards
  const ward = async (code: string, name: string, floor: number, rate: number, rooms: [string, number][]) => {
    const w = await prisma.ward.create({ data: { code, name, floor, dailyRate: rs(rate) } });
    const beds: Record<string, string> = {};
    for (const [num, n] of rooms) {
      const r = await prisma.wardRoom.create({ data: { wardId: w.id, number: num } });
      for (let i = 0; i < n; i++) { const label = `${code}-${num}${n > 1 ? String.fromCharCode(65 + i) : ""}`; const b = await prisma.bed.create({ data: { roomId: r.id, label } }); beds[label] = b.id; }
    }
    return beds;
  };
  const B = {
    ...(await ward("GM", "General Ward — Male", 2, 1500, [["201", 4], ["202", 4]])),
    ...(await ward("GF", "General Ward — Female", 2, 1500, [["211", 4], ["212", 2]])),
    ...(await ward("PW", "Paediatric Ward", 3, 1800, [["301", 3]])),
    ...(await ward("HDU", "High Dependency Unit", 3, 5500, [["310", 4]])),
    ...(await ward("PVT", "Private Rooms", 4, 4000, [["401", 1], ["402", 1], ["403", 1], ["404", 1]])),
  };
  async function admit(p: number, doc: Doc, bed: string, daysAgo: number, reason: string, task?: string) {
    const admittedAt = new Date(Date.now() - daysAgo * 86400000 - 3 * 3600000);
    const adm = await prisma.admission.create({ data: { patientId: pts[p].id, doctorId: doc.id, reason, admittedAt } });
    const enc = await prisma.encounter.create({ data: { patientId: pts[p].id, doctorId: doc.id, type: "IPD", admissionId: adm.id, startedAt: admittedAt } });
    const invc = await invoiceFor(pts[p].id, enc.id, admittedAt);
    await prisma.bedAssignment.create({ data: { admissionId: adm.id, bedId: B[bed], startedAt: admittedAt, assignedById: nurse.id } });
    await prisma.bed.update({ where: { id: B[bed] }, data: { status: "OCCUPIED", statusAt: admittedAt } });
    await prisma.clinicalNote.create({ data: { encounterId: enc.id, authorId: doc.userId, status: "SIGNED", complaint: reason, examination: "Admission examination (demo).", diagnosis: reason, plan: "Admit, IV fluids, monitor vitals 4-hourly.", signedAt: admittedAt, signedById: doc.userId } });
    await prisma.vitals.create({ data: { patientId: pts[p].id, encounterId: enc.id, recordedById: nurse.id, recordedAt: minsAgo(90), tempDeciC: 375, pulse: 92, bpSystolic: 132, bpDiastolic: 84, respRate: 20, spo2: 96 } });
    if (daysAgo >= 1) await pay(invc.id, rs(5000), "CASH", admittedAt, undefined);
    if (task) await prisma.handoffTask.create({ data: { admissionId: adm.id, bedId: B[bed], kind: "Nursing handoff", detail: task } });
    await audit(nurse.id, "ADMITTED", "Admission", adm.id, admittedAt);
    return adm;
  }
  await admit(5, drIyer, "GF-211A", 3, "Community-acquired pneumonia", "Due: IV antibiotic 18:00, recheck SpO₂");
  await admit(16, drMehra, "GM-201B", 1, "Uncontrolled diabetes with dehydration");
  await admit(12, drIyer, "HDU-310A", 2, "Chest pain under evaluation — troponin pending", "Cardiology review requested");
  await admit(19, drPinto, "PVT-402", 4, "Post-operative care — right hip hemiarthroplasty");
  await admit(7, drMehra, "GM-202C", 0, "Dengue fever with thrombocytopenia", "Platelet count 6-hourly");
  // Bed states
  for (const [label, status, note] of [
    ["GM-201C", "CLEANING", "Released after discharge"], ["GF-211C", "CLEANING", "Released after transfer"],
    ["PW-301B", "RESERVED", "Reserved: elective admission tomorrow"], ["PVT-404", "OUT_OF_SERVICE", "AC repair"], ["HDU-310D", "OUT_OF_SERVICE", "Monitor faulty"],
  ] as const) {
    await prisma.bed.update({ where: { id: B[label] }, data: { status, statusNote: note, statusAt: minsAgo(45) } });
    if (status === "CLEANING") await prisma.handoffTask.create({ data: { bedId: B[label], kind: "Clean bed", detail: `${label} ${note.toLowerCase()}`, createdAt: minsAgo(45) } });
  }

  await prisma.facilitySettings.updateMany({ data: { mrnCounter: mrn, invoiceCounter: inv, receiptCounter: rcp } });
  await audit(admin.id, "SETTINGS_UPDATED", "FacilitySettings", "settings", minsAgo(600));
}

/** Hospital 2: a smaller coastal hospital. Its own staff, patients and catalogue, invisible to hospital 1. */
async function seedKonkan(issued: Issued) {
  await prisma.facilitySettings.create({ data: { mrnPrefix: "KCH", invoicePrefix: "KINV", receiptPrefix: "KRCP", name: "Konkan Coast Hospital", address: "4 Harbour View Road, Ratnagiri 415612 (fictional)", phone: "+91 2352 555 010", email: "desk@konkan.example", gstin: "27AAAAK0000A1Z9", registrationNo: "MH/RTN/HOSP/0000 (demo)" } });
  const mk = accounts(issued);
  await mk("admin@konkan.test", "Vaishali Naik", "ADMIN");
  await mk("reception@konkan.test", "Imran Khot", "RECEPTIONIST");
  await mk("nurse@konkan.test", "Sr. Grace Lobo", "NURSE");
  const gm = await prisma.department.create({ data: { code: "GM", name: "General Medicine" } });
  const ped = await prisma.department.create({ data: { code: "PED", name: "Paediatrics" } });
  for (const [email, name, d, room] of [["dr.salvi@konkan.test", "Dr. Ashwin Salvi", gm, "OPD 1"], ["dr.dsilva@konkan.test", "Dr. Leena D'Silva", ped, "OPD 2"]] as const) {
    const u = await mk(email, name, "DOCTOR");
    const doc = await prisma.doctor.create({ data: { userId: u.id, departmentId: d.id, room, consultationFee: rs(400), qualification: "MBBS, MD", slotMinutes: 15 } });
    for (let wd = 1; wd <= 6; wd++) await prisma.doctorSchedule.create({ data: { doctorId: doc.id, weekday: wd, startTime: "09:00", endTime: "17:00" } });
  }
  let n = 200000;
  for (const [f, l, dob, sex, phone] of [
    ["Sagar", "Mayekar", "1981-02-14", "MALE", "+91 90000 20001"], ["Rutuja", "Kadam", "1994-07-21", "FEMALE", "+91 90000 20002"],
    ["Yusuf", "Mulla", "1968-11-30", "MALE", "+91 90000 20003"], ["Asmita", "Bane", "2012-05-05", "FEMALE", "+91 90000 20004"],
    ["Pradeep", "Gawde", "1959-09-12", "MALE", "+91 90000 20005"], ["Sana", "Phansopkar", "1990-03-08", "FEMALE", "+91 90000 20006"],
  ] as const) {
    await prisma.patient.create({ data: { mrn: `KCH-${++n}`, firstName: f, lastName: l, dob: fromISO(dob), sex, phone, allergies: [], allergiesReviewed: true, address: "Demo Lane, Ratnagiri" } });
  }
  await prisma.labTest.create({ data: { code: "CBC", name: "Complete blood count — Haemoglobin", sampleType: "Blood (EDTA)", unit: "g/dL", refRange: "12.0–16.0", price: rs(300) } });
  const para = await prisma.drug.create({ data: { name: "Paracetamol", form: "tablet", strength: "500 mg", unitPrice: 150, taxBps: 1200 } });
  await prisma.drugBatch.create({ data: { drugId: para.id, batchNo: "KPC2410", expiry: fromISO(addDays(T, 365)), quantity: 500 } });
  const ward = await prisma.ward.create({ data: { code: "GW", name: "General ward", floor: 1, dailyRate: rs(900) } });
  const room = await prisma.wardRoom.create({ data: { wardId: ward.id, number: "101" } });
  for (const b of ["GW-101A", "GW-101B", "GW-101C", "GW-101D"]) await prisma.bed.create({ data: { label: b, roomId: room.id } });
  await prisma.facilitySettings.updateMany({ data: { mrnCounter: n } });
}

async function main() {
  console.log(`Seeding fictional platform data (today ${T}, now ${nowIST} IST)…`);
  // Wipe (child → parent). Platform maintenance, so no hospital filter applies.
  const tables = ["AuditLog", "Payment", "InvoiceLine", "Invoice", "HandoffTask", "BedAssignment", "DispenseLine", "Dispensation", "PrescriptionItem", "Prescription", "LabOrder", "NoteAmendment", "ClinicalNote", "Vitals", "Encounter", "Admission", "Appointment", "DrugBatch", "Drug", "LabTest", "Bed", "WardRoom", "Ward", "DoctorSchedule", "Doctor", "Department", "Patient", "Session", "LoginThrottle", "User", "FacilitySettings", "Hospital"];
  for (const t of tables) await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);

  const issued: Issued = [];
  // The platform owner: manages hospitals, never sees patient records.
  await tenant.platform(async () => {
    const password = generatePassword();
    issued.push({ email: "owner@wardline.test", name: "Platform Owner", role: "SUPER_ADMIN", password });
    await prisma.user.create({ data: { email: "owner@wardline.test", name: "Platform Owner", role: "SUPER_ADMIN", hospitalId: null, passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true } });
  });
  const sahyadri = await prisma.hospital.create({ data: { slug: "sahyadri", name: "Sahyadri Community Hospital" } });
  const konkan = await prisma.hospital.create({ data: { slug: "konkan", name: "Konkan Coast Hospital" } });
  await tenant.run(sahyadri.id, () => seedSahyadri(issued));
  await tenant.run(konkan.id, () => seedKonkan(issued));

  const dbName = new URL(process.env.DATABASE_URL ?? "postgresql://x/unknown").pathname.slice(1);
  const file = writeCredentialsFile(issued, dbName, { replace: true });
  console.log(`Done. 2 hospitals, ${issued.length} accounts. Temporary passwords were written to ${file} (git-ignored).`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
