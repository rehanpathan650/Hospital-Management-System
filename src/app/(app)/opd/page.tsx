import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { fromISO, hotelToday, isISODate, toISO } from "@/lib/dates";
import { OpdQueue, type QueueData } from "@/components/opd/queue";

export const metadata = { title: "OPD queue" };
export const dynamic = "force-dynamic";

function age(dob: Date, on: string) {
  const d = toISO(dob);
  let a = Number(on.slice(0, 4)) - Number(d.slice(0, 4));
  if (on.slice(5) < d.slice(5)) a -= 1;
  return a;
}

export default async function OpdPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePage("opd.queue");
  const sp = await searchParams;
  const s = await getSettings();
  const today = hotelToday(s.timezone);
  const date = sp.date && isISODate(sp.date) ? sp.date : today;
  const myDoctor = user.role === "DOCTOR" ? await prisma.doctor.findUnique({ where: { userId: user.id } }) : null;

  const [departments, doctors, appts] = await Promise.all([
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.doctor.findMany({ include: { user: true, department: true }, orderBy: { user: { name: "asc" } } }),
    prisma.appointment.findMany({
      where: { date: fromISO(date) },
      include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true, dob: true, sex: true, phone: true } }, encounter: { select: { id: true, _count: { select: { vitals: true } }, invoice: { select: { id: true, status: true } } } } },
      orderBy: [{ token: "asc" }],
    }),
  ]);

  const data: QueueData = {
    today,
    date,
    nowISO: new Date().toISOString(),
    timezone: s.timezone,
    role: user.role,
    myDoctorId: myDoctor?.id ?? null,
    caps: {
      manage: can(user.role, "opd.manage"),
      consult: can(user.role, "opd.consult"),
      chart: can(user.role, "chart.view"),
      vitals: can(user.role, "vitals.record"),
      register: can(user.role, "patient.register"),
      billing: can(user.role, "billing.view"),
    },
    departments: departments.map((d) => ({ id: d.id, name: d.name, code: d.code })),
    doctors: doctors.map((d) => ({ id: d.id, name: d.user.name, departmentId: d.departmentId, department: d.department.name, room: d.room, fee: d.consultationFee })),
    appointments: appts.map((a) => ({
      id: a.id,
      token: a.token,
      doctorId: a.doctorId,
      type: a.type,
      status: a.status,
      slotTime: a.slotTime,
      reason: a.reason,
      checkedInAt: a.checkedInAt?.toISOString() ?? null,
      calledAt: a.calledAt?.toISOString() ?? null,
      completedAt: a.completedAt?.toISOString() ?? null,
      cancelReason: a.cancelReason,
      encounterId: a.encounter?.id ?? null,
      vitalsTaken: (a.encounter?._count.vitals ?? 0) > 0,
      invoiceId: a.encounter?.invoice?.id ?? null,
      invoicePaid: a.encounter?.invoice?.status === "PAID",
      patient: { id: a.patient.id, mrn: a.patient.mrn, name: `${a.patient.firstName} ${a.patient.lastName}`.trim(), age: age(a.patient.dob, date), sex: a.patient.sex, phone: a.patient.phone },
    })),
  };
  // Preselect a patient when arriving from registration ("Book appointment" / "Use this record").
  const pre = sp.patient ? await prisma.patient.findUnique({ where: { id: sp.patient } }) : null;
  const prePatient = pre ? { id: pre.id, mrn: pre.mrn, name: `${pre.firstName} ${pre.lastName}`.trim(), dob: toISO(pre.dob), sex: pre.sex, phone: pre.phone } : null;
  return <OpdQueue data={data} prePatient={prePatient} initial={{ open: sp.open ?? null, book: sp.book === "1", walkin: sp.walkin === "1", dept: sp.dept ?? "", doctor: sp.doctor ?? (sp.mine === "1" && myDoctor ? myDoctor.id : ""), status: sp.status ?? "", q: sp.q ?? "", slot: sp.slot ?? "" }} />;
}
