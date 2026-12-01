/**
 * Staging load + integrity check. Run against a NON-production database filled with fictional data.
 *
 *   BASE_URL=http://localhost:3100 DATABASE_URL=postgres://…/hospital_load npx tsx --require ./tests/preload.cjs tests/load/load-check.ts
 *
 * 1. Concurrent reads (OPD queue, patient search, ward board, display feed) with real session cookies.
 * 2. While reads run: two staff allocate the same bed at the same moment (repeated over several beds).
 * 3. Duplicate payment submissions with one idempotency key.
 * 4. Authorization over HTTP: restricted roles and anonymous callers cannot retrieve restricted records.
 * Reports request volume, p50/p95/p99 latency, error rate and integrity results. Sessions it creates are removed.
 */
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import * as hms from "../../src/lib/hms";
import type { SessionUser } from "../../src/lib/auth";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const TOTAL = Number(process.env.REQUESTS ?? 2000);
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 40);
const COOKIE = process.env.COOKIE_NAME ?? "__Host-hms_session";
const prisma = new PrismaClient();
const created: string[] = [];

async function sessionFor(email: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { email } });
  const token = randomBytes(32).toString("base64url");
  const id = createHash("sha256").update(token).digest("hex");
  await prisma.session.create({ data: { id, userId: u.id, expiresAt: new Date(Date.now() + 3600_000) } });
  created.push(id);
  return { cookie: `${COOKIE}=${token}`, user: { id: u.id, email: u.email, name: u.name, role: u.role } as SessionUser };
}

const pct = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];

async function main() {
  const [rec, doc, nurse, lab, bill] = await Promise.all(
    ["reception", "dr.mehra", "nurse", "lab", "billing"].map((r) => sessionFor(`${r}@sahyadri.test`)),
  );
  const mix: { path: string; cookie: string; w: number }[] = [
    { path: "/opd", cookie: rec.cookie, w: 45 },
    { path: "/opd?mine=1", cookie: doc.cookie, w: 15 },
    { path: "/patients?q=kavy", cookie: rec.cookie, w: 15 },
    { path: "/wards", cookie: nurse.cookie, w: 15 },
    { path: "/api/display", cookie: "", w: 10 },
  ];
  const pick = () => { let r = Math.random() * 100; for (const m of mix) { if ((r -= m.w) < 0) return m; } return mix[0]; };

  // Warm up (first render compiles nothing in production, but primes pools/caches).
  for (const m of mix) await fetch(BASE + m.path, { headers: { cookie: m.cookie }, redirect: "manual" });

  const lat: number[] = []; const byPath: Record<string, number[]> = {}; let errors = 0; const statuses: Record<number, number> = {};
  let issued = 0;
  const started = Date.now();
  const worker = async () => {
    while (issued < TOTAL) {
      issued++;
      const m = pick();
      const t = performance.now();
      try {
        const res = await fetch(BASE + m.path, { headers: { cookie: m.cookie }, redirect: "manual" });
        await res.arrayBuffer();
        const ms = performance.now() - t;
        statuses[res.status] = (statuses[res.status] ?? 0) + 1;
        if (res.status !== 200) errors++;
        lat.push(ms); (byPath[m.path] ??= []).push(ms);
      } catch { errors++; }
    }
  };

  // Conflicting writes run while the readers are busy.
  const conflict = (async () => {
    await new Promise((r) => setTimeout(r, 1500));
    const doctor = await prisma.doctor.findFirstOrThrow({ where: { userId: doc.user.id } });
    const beds = await prisma.bed.findMany({ where: { status: "AVAILABLE" }, take: 5 });
    const results: { bed: string; ok: number; rejected: number; active: number }[] = [];
    for (const b of beds) {
      const [p1, p2] = await Promise.all([1, 2].map((i) => hms.registerPatient(rec.user, { firstName: "Bedrace", lastName: `${i}x${randomBytes(3).toString("hex")}`, dob: "1970-01-01", sex: "FEMALE", phone: `+91 98${Date.now().toString().slice(-6)}${i}${Math.floor(Math.random() * 10)}`, allergies: [], allergiesReviewed: true }, { confirmNotDuplicate: true })));
      const race = await Promise.allSettled([p1, p2].map((p) => hms.admit(nurse.user, { patientId: p.id, doctorId: doctor.id, bedId: b.id, reason: "Load check", requestKey: randomUUID() })));
      const active = await prisma.bedAssignment.count({ where: { bedId: b.id, endedAt: null } });
      results.push({ bed: b.label, ok: race.filter((r) => r.status === "fulfilled").length, rejected: race.filter((r) => r.status === "rejected").length, active });
      for (const r of race) if (r.status === "fulfilled") { await hms.discharge(doc.user, r.value.id, { summary: "Load check discharge." }); await hms.setBedStatus(nurse.user, b.id, "AVAILABLE"); }
    }
    return results;
  })();

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const elapsed = (Date.now() - started) / 1000;
  const bedRaces = await conflict;

  // Duplicate payment submissions (double-click / network retry).
  const inv = await prisma.invoice.findFirstOrThrow({ where: { status: "OPEN" }, orderBy: { createdAt: "desc" } });
  const before = await prisma.payment.count({ where: { invoiceId: inv.id } });
  const key = randomUUID();
  await Promise.allSettled(Array.from({ length: 5 }, () => hms.recordPayment(bill.user, inv.id, { method: "CASH", amountPaise: 100, idempotencyKey: key })));
  const paymentRows = (await prisma.payment.count({ where: { invoiceId: inv.id } })) - before;

  // Authorization over HTTP.
  const patient = await prisma.patient.findFirstOrThrow({ where: { encounters: { some: { note: { isNot: null } } } } });
  const authz = [
    { name: "lab tech → notes API", res: await fetch(`${BASE}/api/patients/${patient.id}/notes`, { headers: { cookie: lab.cookie } }), expect: 403 },
    { name: "billing → notes API", res: await fetch(`${BASE}/api/patients/${patient.id}/notes`, { headers: { cookie: bill.cookie } }), expect: 403 },
    { name: "doctor → invoice API", res: await fetch(`${BASE}/api/invoices/${inv.id}`, { headers: { cookie: doc.cookie } }), expect: 403 },
    { name: "anonymous → notes API", res: await fetch(`${BASE}/api/patients/${patient.id}/notes`), expect: 401 },
    // Streaming pages (loading.tsx) send 200 before notFound() runs, so check the content: not-found screen, no patient data.
    { name: "lab tech → chart page (no data)", res: await (async () => { const r = await fetch(`${BASE}/patients/${patient.id}`, { headers: { cookie: lab.cookie }, redirect: "manual" }); const t = await r.text(); const ok = /isn(&#x27;|')t available/.test(t) && !t.includes(patient.lastName) && !t.includes(patient.mrn) && !t.includes(patient.phone); return new Response(null, { status: ok ? 404 : 599 }); })(), expect: 404 },
    { name: "doctor → notes API (allowed)", res: await fetch(`${BASE}/api/patients/${patient.id}/notes`, { headers: { cookie: doc.cookie } }), expect: 200 },
  ].map((a) => ({ name: a.name, status: a.res.status, pass: a.res.status === a.expect }));

  lat.sort((a, b) => a - b);
  const summary = {
    requests: issued,
    concurrency: CONCURRENCY,
    seconds: Number(elapsed.toFixed(1)),
    throughputRps: Number((lat.length / elapsed).toFixed(1)),
    latencyMs: { p50: Math.round(pct(lat, 50)), p95: Math.round(pct(lat, 95)), p99: Math.round(pct(lat, 99)), max: Math.round(lat[lat.length - 1]) },
    errorRatePct: Number(((errors / Math.max(1, lat.length)) * 100).toFixed(2)),
    statuses,
    p95ByPath: Object.fromEntries(Object.entries(byPath).map(([k, v]) => { v.sort((a, b) => a - b); return [k, Math.round(pct(v, 95))]; })),
    bedRaces,
    duplicatePaymentRows: paymentRows,
    authz,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { await prisma.session.deleteMany({ where: { id: { in: created } } }); await prisma.$disconnect(); });
