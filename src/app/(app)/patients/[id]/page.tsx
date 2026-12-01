import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/hms";
import { hotelToday, toISO } from "@/lib/dates";
import { summarizeInvoice } from "@/lib/billing";
import { ChartWorkspace, type ChartData } from "@/components/chart/workspace";
import { PatientRecord } from "@/components/patients/record";

export const dynamic = "force-dynamic";
export const metadata = { title: "Patient" };

function ageOf(dob: Date, on: string) {
  const d = toISO(dob);
  let a = Number(on.slice(0, 4)) - Number(d.slice(0, 4));
  if (on.slice(5) < d.slice(5)) a -= 1;
  return a;
}

export default async function PatientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ encounter?: string }> }) {
  const user = await requirePage("patient.search");
  const { id } = await params;
  const sp = await searchParams;
  const s = await getSettings();
  const today = hotelToday(s.timezone);
  const p = await prisma.patient.findUnique({ where: { id } });
  if (!p) notFound();
  const identity = {
    id: p.id, mrn: p.mrn, name: `${p.firstName} ${p.lastName}`.trim(), firstName: p.firstName, lastName: p.lastName, dob: toISO(p.dob), age: ageOf(p.dob, today), sex: p.sex,
    phone: p.phone, email: p.email, address: p.address, bloodGroup: p.bloodGroup, allergies: p.allergies, allergiesReviewed: p.allergiesReviewed, emergencyName: p.emergencyName, emergencyPhone: p.emergencyPhone,
  };

  // Non-clinical roles get demographics, visits and (if allowed) invoices — never notes, vitals or results.
  if (!can(user.role, "chart.view")) {
    if (!can(user.role, "patient.demographics")) notFound();
    const [visits, invoices] = await Promise.all([
      prisma.appointment.findMany({ where: { patientId: id }, include: { doctor: { include: { user: true, department: true } } }, orderBy: [{ date: "desc" }, { token: "desc" }], take: 30 }),
      can(user.role, "billing.view") ? prisma.invoice.findMany({ where: { patientId: id }, include: { lines: true, payments: true }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
    ]);
    await audit(prisma, { userId: user.id, action: "RECORD_VIEWED", entityType: "Patient", entityId: id, details: { scope: "demographics", role: user.role } });
    return (
      <PatientRecord
        patient={identity}
        canEdit={can(user.role, "patient.register")}
        canBook={can(user.role, "opd.manage")}
        today={today}
        visits={visits.map((v) => ({ id: v.id, date: toISO(v.date), slot: v.slotTime, token: v.token, status: v.status, doctor: v.doctor.user.name, department: v.doctor.department.name }))}
        invoices={invoices.map((i) => ({ id: i.id, number: i.number, status: i.status, createdAt: i.createdAt.toISOString(), balance: summarizeInvoice(i.lines, i.payments).balance, total: summarizeInvoice(i.lines, i.payments).total }))}
      />
    );
  }

  const myDoctor = user.role === "DOCTOR" ? await prisma.doctor.findUnique({ where: { userId: user.id } }) : null;
  const canNotes = can(user.role, "notes.view");
  const [encounters, vitals, drugs, tests, admission, users] = await Promise.all([
    prisma.encounter.findMany({
      where: { patientId: id },
      include: {
        doctor: { include: { user: true, department: true } },
        appointment: true,
        // Loaded for typing; only serialised to the browser when canNotes is true.
        note: { include: { amendments: { orderBy: { createdAt: "desc" } } } },
        prescriptions: { include: { items: { include: { drug: true } } }, orderBy: { createdAt: "desc" } },
        labOrders: { include: { test: true }, orderBy: { orderedAt: "desc" } },
        admission: { include: { assignments: { where: { endedAt: null }, include: { bed: true } } } },
      },
      orderBy: { startedAt: "desc" },
    }),
    prisma.vitals.findMany({ where: { patientId: id }, orderBy: { recordedAt: "desc" }, take: 20 }),
    prisma.drug.findMany({ orderBy: { name: "asc" }, include: { batches: { where: { quantity: { gt: 0 } }, select: { quantity: true } } } }),
    prisma.labTest.findMany({ orderBy: { name: "asc" } }),
    prisma.admission.findFirst({ where: { patientId: id, status: "ADMITTED" }, include: { assignments: { where: { endedAt: null }, include: { bed: { include: { room: { include: { ward: true } } } } } } } }),
    prisma.user.findMany({ select: { id: true, name: true } }),
  ]);
  const nameOf = (uid: string | null | undefined) => users.find((u) => u.id === uid)?.name ?? "—";
  await audit(prisma, { userId: user.id, action: "CHART_VIEWED", entityType: "Patient", entityId: id, details: { notes: canNotes } });

  const current = (sp.encounter && encounters.find((e) => e.id === sp.encounter)) || encounters.find((e) => e.status === "OPEN" && (!myDoctor || e.doctorId === myDoctor.id)) || encounters.find((e) => e.status === "OPEN") || encounters.find((e) => e.closedAt && Date.now() - e.closedAt.getTime() < 12 * 3600_000) || null;

  const data: ChartData = {
    today,
    timezone: s.timezone,
    role: user.role,
    canNotes,
    canWriteNotes: can(user.role, "notes.write"),
    canVitals: can(user.role, "vitals.record"),
    canPrescribe: can(user.role, "rx.write"),
    canOrderLab: can(user.role, "lab.order"),
    myDoctorId: myDoctor?.id ?? null,
    patient: identity,
    admission: admission ? { id: admission.id, admittedAt: admission.admittedAt.toISOString(), bed: admission.assignments[0] ? `${admission.assignments[0].bed.label} · ${admission.assignments[0].bed.room.ward.name}` : null, reason: admission.reason } : null,
    currentEncounterId: current?.id ?? null,
    encounters: encounters.map((e) => {
      const note = canNotes && e.note ? e.note : null;
      return {
        id: e.id,
        type: e.type,
        status: e.status,
        startedAt: e.startedAt.toISOString(),
        closedAt: e.closedAt?.toISOString() ?? null,
        doctorId: e.doctorId,
        doctor: e.doctor.user.name,
        department: e.doctor.department.name,
        token: e.appointment?.token ?? null,
        reason: e.appointment?.reason ?? e.admission?.reason ?? "",
        followUpDate: e.followUpDate ? toISO(e.followUpDate) : null,
        followUpNotes: e.followUpNotes,
        note: note
          ? {
              status: note.status, complaint: note.complaint, history: note.history, examination: note.examination, diagnosis: note.diagnosis, plan: note.plan,
              version: note.version, signedAt: note.signedAt?.toISOString() ?? null, signedBy: nameOf(note.signedById), updatedAt: note.updatedAt.toISOString(),
              amendments: note.amendments.map((a) => ({ id: a.id, reason: a.reason, by: nameOf(a.authorId), at: a.createdAt.toISOString(), previous: a.previous as Record<string, string | number> })),
            }
          : null,
        prescriptions: e.prescriptions.map((r) => ({ id: r.id, status: r.status, authorizedAt: r.authorizedAt?.toISOString() ?? null, items: r.items.map((i) => ({ id: i.id, drug: `${i.drug.name} ${i.drug.strength} ${i.drug.form}`, dose: i.dose, frequency: i.frequency, durationDays: i.durationDays, quantity: i.quantity, instructions: i.instructions })) })),
        labs: e.labOrders.map((o) => ({
          id: o.id, test: o.test.name, code: o.test.code, status: o.status, priority: o.priority, orderedAt: o.orderedAt.toISOString(),
          // Results are published to the chart only once verified.
          value: o.status === "VERIFIED" ? o.resultValue : null, unit: o.resultUnit ?? o.test.unit, refRange: o.refRange ?? o.test.refRange, flag: o.status === "VERIFIED" ? o.flag : null,
          note: o.status === "VERIFIED" ? o.resultNote : null, verifiedAt: o.verifiedAt?.toISOString() ?? null, verifiedBy: o.verifiedById ? nameOf(o.verifiedById) : null, collectedAt: o.collectedAt?.toISOString() ?? null,
        })),
      };
    }),
    vitals: vitals.map((v) => ({ id: v.id, at: v.recordedAt.toISOString(), by: nameOf(v.recordedById), encounterId: v.encounterId, tempDeciC: v.tempDeciC, pulse: v.pulse, bpSystolic: v.bpSystolic, bpDiastolic: v.bpDiastolic, respRate: v.respRate, spo2: v.spo2, weightG: v.weightG, heightCm: v.heightCm })),
    drugs: drugs.map((d) => ({ id: d.id, label: `${d.name} ${d.strength} ${d.form}`, stock: d.batches.reduce((a, b) => a + b.quantity, 0) })),
    tests: tests.map((t) => ({ id: t.id, name: t.name, code: t.code, sampleType: t.sampleType, price: t.price })),
  };
  // Keyed by patient so local drafts never carry over to another patient.
  return <ChartWorkspace key={data.patient.id} data={data} />;
}
