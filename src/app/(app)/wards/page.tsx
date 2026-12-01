import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { hotelToday, toISO } from "@/lib/dates";
import { WardBoard, type WardData } from "@/components/wards/board";

export const metadata = { title: "Ward board" };
export const dynamic = "force-dynamic";

export default async function WardsPage({ searchParams }: { searchParams: Promise<{ status?: string; ward?: string }> }) {
  const user = await requirePage("ward.view");
  const sp = await searchParams;
  const s = await getSettings();
  const today = hotelToday(s.timezone);
  const detail = can(user.role, "ward.patientDetail");
  const [wards, active, tasks, doctors] = await Promise.all([
    prisma.ward.findMany({ include: { rooms: { include: { beds: { orderBy: { label: "asc" } } }, orderBy: { number: "asc" } } }, orderBy: { floor: "asc" } }),
    prisma.bedAssignment.findMany({ where: { endedAt: null }, include: { admission: { include: { patient: true, doctor: { include: { user: true } } } } } }),
    prisma.handoffTask.findMany({ where: { status: "OPEN" }, include: { bed: true, admission: { include: { patient: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.doctor.findMany({ include: { user: true, department: true }, orderBy: { user: { name: "asc" } } }),
  ]);
  const age = (dob: Date) => { const d = toISO(dob); let a = Number(today.slice(0, 4)) - Number(d.slice(0, 4)); if (today.slice(5) < d.slice(5)) a--; return a; };
  const data: WardData = {
    timezone: s.timezone,
    role: user.role,
    caps: { detail, admit: can(user.role, "ward.admit"), transfer: can(user.role, "ward.transfer"), discharge: can(user.role, "ward.discharge"), bedStatus: can(user.role, "ward.bedStatus"), register: can(user.role, "patient.register"), chart: can(user.role, "chart.view") },
    wards: wards.map((w) => ({
      id: w.id, code: w.code, name: w.name, floor: w.floor, dailyRate: w.dailyRate,
      rooms: w.rooms.map((r) => ({
        id: r.id, number: r.number,
        beds: r.beds.map((b) => {
          const a = active.find((x) => x.bedId === b.id);
          const p = a?.admission.patient;
          return {
            id: b.id, label: b.label, status: b.status, statusNote: b.statusNote, statusAt: b.statusAt.toISOString(),
            occupant: a && p ? {
              admissionId: a.admissionId, since: a.startedAt.toISOString(), admittedAt: a.admission.admittedAt.toISOString(),
              // Patient details by role: clinical staff see full context; others see a minimal identifier.
              name: detail ? `${p.firstName} ${p.lastName}`.trim() : `${p.firstName.charAt(0)}. ${p.lastName}`.trim(),
              mrn: p.mrn, patientId: p.id, age: detail ? age(p.dob) : null, sex: detail ? p.sex : null,
              doctor: detail ? a.admission.doctor.user.name : null, reason: detail ? a.admission.reason : null, allergies: detail ? p.allergies : [],
            } : null,
          };
        }),
      })),
    })),
    tasks: tasks.map((t) => ({ id: t.id, kind: t.kind, detail: t.detail, createdAt: t.createdAt.toISOString(), bed: t.bed?.label ?? null, patient: t.admission ? (detail ? `${t.admission.patient.firstName} ${t.admission.patient.lastName}` : t.admission.patient.mrn) : null })),
    doctors: doctors.map((d) => ({ id: d.id, name: d.user.name, department: d.department.name })),
  };
  return <WardBoard data={data} initialStatus={sp.status ?? ""} initialWard={sp.ward ?? ""} />;
}
