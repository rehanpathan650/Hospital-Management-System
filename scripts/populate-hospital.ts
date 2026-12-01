/**
 * Fill an existing hospital with a working starter setup (FICTIONAL people only):
 * departments, three doctors with timetables, one of every other staff role, a lab test list,
 * medicines with stock, wards with beds, patients, two weeks of past OPD visits, today's queue
 * and a few current admissions.
 *
 *   npm run platform:populate -- <slug>
 *
 * Staff get random temporary passwords (changed at first sign-in), written only to the git-ignored
 * credentials file for this database. Safe to re-run: existing staff, catalogue and wards are reused.
 * Runs inside the hospital through the isolating database client, like the app itself.
 */
import bcrypt from "bcryptjs";
import type { Role } from "@prisma/client";
import { prisma } from "../src/lib/db";
import { tenant } from "../src/lib/tenant";
import * as hms from "../src/lib/hms";
import { addDays, fromISO } from "../src/lib/dates";
import { generatePassword, writeCredentialsFile } from "../src/lib/passwords";
import type { SessionUser } from "../src/lib/auth";

const FIRST = ["Aarav", "Meera", "Rohan", "Fatima", "Ishaan", "Lakshmi", "Tenzin", "Priya", "Kabir", "Sneha", "Joseph", "Ananya", "Gurpreet", "Zoya", "Vikram", "Shreya", "Devendra", "Maria", "Arjun", "Hema", "Omkar", "Nandini", "Sagar", "Rutuja", "Yusuf", "Asmita", "Pradeep", "Sana", "Kiran", "Pooja"];
const LAST = ["Deshmukh", "Kulkarni", "Patwardhan", "Shaikh", "Gokhale", "Naik", "Dorje", "Chandran", "Malhotra", "Wagh", "Kuriakose", "Bhosale", "Sandhu", "Mirza", "Rathod", "Joshi", "Thakur", "Fernandes", "Pillai", "Joglekar", "Sawant", "Raghavan", "Mayekar", "Kadam", "Mulla", "Bane", "Gawde", "Salvi", "Pawar", "More"];
const STAFF_NAMES: Record<string, string[]> = {
  sahyadri: ["Sameer Joshi", "Sr. Anita D'Souza", "Prakash Shinde", "Farah Qureshi", "Nikhil Bhosale", "Dr. Kavitha Iyer", "Dr. Neha Kapoor", "Dr. Joel Pinto"],
  konkan: ["Imran Khot", "Sr. Grace Lobo", "Ramesh Surve", "Nazia Phansopkar", "Tejas Mhatre", "Dr. Ashwin Salvi", "Dr. Leena D'Silva", "Dr. Mahesh Rane"],
  deccan: ["Pallavi Jadhav", "Sr. Mary Thomas", "Santosh Gaikwad", "Ayesha Inamdar", "Rahul Pawar", "Dr. Sunil Chavan", "Dr. Rashmi Kale", "Dr. Faisal Momin"],
};

// Small deterministic random so each hospital gets its own, repeatable mix.
function rng(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 2 ** 32; }

async function main() {
  const slug = process.argv[2];
  if (!slug) throw new Error("Usage: npm run platform:populate -- <slug>");
  const hospital = await tenant.platform(() => prisma.hospital.findUniqueOrThrow({ where: { slug } }));
  const issued: { email: string; name: string; role: string; password: string }[] = [];
  await tenant.run(hospital.id, async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { role: "ADMIN" } });
    const domain = admin.email.split("@")[1]!;
    const names = STAFF_NAMES[slug] ?? STAFF_NAMES.deccan!;
    const rand = rng(slug);
    const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]!;
    const settings = await hms.getSettings();

    // ── Staff (one per role, three doctors)
    const staffUser = async (local: string, name: string, role: Role) => {
      const email = `${local}@${domain}`;
      const existing = await tenant.platform(() => prisma.user.findUnique({ where: { email } }));
      if (existing) return existing;
      const password = generatePassword();
      issued.push({ email, name: `${name} (${hospital.name})`, role, password });
      return prisma.user.create({ data: { email, name, role, passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true } });
    };
    const reception = await staffUser("reception", names[0]!, "RECEPTIONIST");
    await staffUser("nurse", names[1]!, "NURSE");
    await staffUser("lab", names[2]!, "LAB_TECH");
    await staffUser("pharmacy", names[3]!, "PHARMACIST");
    await staffUser("billing", names[4]!, "BILLING");

    const dept = async (code: string, name: string) => (await prisma.department.findFirst({ where: { code } })) ?? prisma.department.create({ data: { code, name } });
    const depts = [await dept("GM", "General Medicine"), await dept("PED", "Paediatrics"), await dept("ORT", "Orthopaedics")];
    const doctors = [];
    for (const [i, name] of names.slice(5, 8).entries()) {
      const local = `dr.${name.replace(/^Dr\.\s*/, "").split(" ").pop()!.toLowerCase().replace(/[^a-z]/g, "")}`;
      const u = await staffUser(local, name, "DOCTOR");
      let d = await prisma.doctor.findUnique({ where: { userId: u.id } });
      if (!d) {
        d = await prisma.doctor.create({ data: { userId: u.id, departmentId: depts[i]!.id, room: `OPD ${i * 2 + 1}`, consultationFee: [50000, 60000, 70000][i]!, qualification: ["MBBS, MD", "MBBS, DCH", "MBBS, MS (Ortho)"][i]!, slotMinutes: 15 } });
        await prisma.doctorSchedule.createMany({ data: [1, 2, 3, 4, 5, 6].flatMap((weekday) => [{ doctorId: d!.id, weekday, startTime: "09:00", endTime: "13:00" }, { doctorId: d!.id, weekday, startTime: "16:00", endTime: "20:00" }]) });
      }
      doctors.push(d);
    }

    // ── Catalogue: lab tests, medicines with stock, wards and beds
    const today = await hms.today();
    for (const [code, name, sampleType, unit, refRange, price] of [
      ["CBC", "Complete blood count — Haemoglobin", "Blood (EDTA)", "g/dL", "12.0–16.0", 35000], ["FBS", "Fasting blood sugar", "Blood (fluoride)", "mg/dL", "70–100", 12000],
      ["HBA1C", "HbA1c", "Blood (EDTA)", "%", "4.0–5.6", 55000], ["CRP", "C-reactive protein", "Serum", "mg/L", "0–5", 45000],
      ["CREAT", "Serum creatinine", "Serum", "mg/dL", "0.6–1.2", 25000], ["TSH", "TSH", "Serum", "mIU/L", "0.4–4.0", 40000],
    ] as const) {
      if (!(await prisma.labTest.findFirst({ where: { code } }))) await prisma.labTest.create({ data: { code, name, sampleType, unit, refRange, price } });
    }
    for (const [name, form, strength, unitPrice, batch, qty] of [
      ["Paracetamol", "tablet", "500 mg", 150, "PCM", 800], ["Amoxicillin", "capsule", "500 mg", 600, "AMX", 300], ["Metformin", "tablet", "500 mg", 200, "MET", 900],
      ["Amlodipine", "tablet", "5 mg", 300, "AML", 400], ["Pantoprazole", "tablet", "40 mg", 500, "PAN", 300], ["Cetirizine", "tablet", "10 mg", 120, "CTZ", 250],
      ["ORS sachet", "sachet", "21 g", 1800, "ORS", 150], ["Salbutamol syrup", "syrup", "2 mg/5 mL", 6500, "SAL", 40],
    ] as const) {
      if (await prisma.drug.findFirst({ where: { name, strength, form } })) continue;
      const d = await prisma.drug.create({ data: { name, form, strength, unitPrice, taxBps: 1200 } });
      await prisma.drugBatch.create({ data: { drugId: d.id, batchNo: `${batch}${slug.slice(0, 2).toUpperCase()}01`, expiry: fromISO(addDays(today, 300 + Math.floor(rand() * 300))), quantity: qty } });
    }
    const beds: string[] = [];
    for (const [code, name, floor, rate, rooms] of [["GW", "General ward", 1, 90000, [["101", 4], ["102", 4]]], ["PVT", "Private rooms", 2, 250000, [["201", 1], ["202", 1], ["203", 1], ["204", 1]]], ["HDU", "High dependency", 3, 400000, [["301", 2]]]] as const) {
      let w = await prisma.ward.findFirst({ where: { code } });
      if (!w) {
        w = await prisma.ward.create({ data: { code, name, floor, dailyRate: rate } });
        for (const [num, n] of rooms) {
          const r = await prisma.wardRoom.create({ data: { wardId: w.id, number: num } });
          for (let i = 0; i < n; i++) await prisma.bed.create({ data: { roomId: r.id, label: `${code}-${num}${n > 1 ? String.fromCharCode(65 + i) : ""}` } });
        }
      }
    }
    beds.push(...(await prisma.bed.findMany({ where: { status: "AVAILABLE" }, orderBy: { label: "asc" }, select: { id: true } })).map((b) => b.id));

    // ── Patients (fictional)
    const existingPatients = await prisma.patient.count();
    const target = 30;
    let mrn = settings.mrnCounter;
    for (let i = existingPatients; i < target; i++) {
      const first = pick(FIRST), last = pick(LAST);
      const year = 1945 + Math.floor(rand() * 75), month = 1 + Math.floor(rand() * 12), day = 1 + Math.floor(rand() * 27);
      await prisma.patient.create({ data: {
        mrn: `${settings.mrnPrefix}-${++mrn}`, firstName: first, lastName: last, sex: rand() < 0.5 ? "MALE" : "FEMALE",
        dob: fromISO(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`),
        phone: `+91 9${String(Math.floor(rand() * 1e9)).padStart(9, "0")}`, allergies: rand() < 0.15 ? [pick(["Penicillin", "Sulfa drugs", "Peanuts", "Aspirin"])] : [], allergiesReviewed: true,
        bloodGroup: pick(["O+", "B+", "A+", "AB+", "O-"]), address: "Demo address (fictional)", createdAt: new Date(Date.now() - Math.floor(rand() * 60) * 86_400_000),
      } });
    }
    await prisma.facilitySettings.updateMany({ data: { mrnCounter: mrn } });
    const patients = await prisma.patient.findMany({ select: { id: true }, orderBy: { createdAt: "asc" } });

    // ── Two weeks of completed OPD visits (for trends), only once
    if ((await prisma.appointment.count({ where: { status: "COMPLETED" } })) === 0) {
      for (let back = 14; back >= 1; back--) {
        const date = addDays(today, -back);
        if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0) continue; // closed on Sundays
        for (const [di, d] of doctors.entries()) {
          const n = 2 + Math.floor(rand() * 5);
          for (let t = 1; t <= n; t++) {
            const p = patients[(back * 7 + di * 3 + t) % patients.length]!;
            const start = new Date(`${date}T${String(9 + t).padStart(2, "0")}:00:00+05:30`);
            const appt = await prisma.appointment.create({ data: { patientId: p.id, doctorId: d.id, date: fromISO(date), token: t, type: "WALK_IN", status: "COMPLETED", reason: "OPD visit", checkedInAt: start, calledAt: start, completedAt: new Date(start.getTime() + 15 * 60_000) } });
            await prisma.encounter.create({ data: { patientId: p.id, doctorId: d.id, appointmentId: appt.id, type: "OPD", status: "CLOSED", startedAt: start, closedAt: new Date(start.getTime() + 15 * 60_000) } });
          }
        }
      }
    }

    // ── Today: a short queue and a few admissions, through the app's own rules
    const asUser = (u: { id: string; email: string; name: string; role: Role }): SessionUser => ({ id: u.id, email: u.email, name: u.name, role: u.role, hospitalId: hospital.id, hospitalSlug: slug, hospitalName: hospital.name });
    const rec = asUser(reception);
    if ((await prisma.appointment.count({ where: { date: fromISO(today) } })) === 0) {
      for (let i = 0; i < 6; i++) await hms.addWalkIn(rec, { patientId: patients[patients.length - 1 - i]!.id, doctorId: doctors[i % doctors.length]!.id, reason: pick(["Fever", "Follow-up", "Cough and cold", "Knee pain", "BP check", "Vaccination"]) });
    }
    if ((await prisma.admission.count()) === 0) {
      for (let i = 0; i < 3 && i < beds.length; i++) {
        await hms.admit(rec, { patientId: patients[i]!.id, doctorId: doctors[i % doctors.length]!.id, bedId: beds[i * 3]!, reason: pick(["Dengue fever, observation", "Post-operative care", "Pneumonia", "Uncontrolled diabetes"]) });
      }
    }
    console.log(`${hospital.name}: ${await prisma.user.count()} staff, ${await prisma.patient.count()} patients, ${await prisma.bed.count()} beds, ${await prisma.appointment.count()} visits, ${await prisma.admission.count()} admissions.`);
  });

  if (issued.length) {
    const db = new URL(process.env.DATABASE_URL ?? "postgresql://x/unknown").pathname.slice(1);
    const file = writeCredentialsFile(issued, db);
    console.log(`${issued.length} new staff accounts. Temporary passwords written to ${file} (git-ignored).`);
  }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
