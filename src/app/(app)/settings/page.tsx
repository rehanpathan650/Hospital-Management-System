import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { PageHeader } from "@/components/page-header";
import { SettingsForms } from "@/components/settings-forms";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await requirePage("settings.manage");
  const [s, users, signIns, departments] = await Promise.all([
    getSettings(),
    prisma.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }], select: { id: true, name: true, email: true, role: true, active: true, doctor: { select: { room: true, consultationFee: true, qualification: true, department: { select: { name: true } } } } } }),
    // Last successful sign-in per account, from the audit trail (helps spot stale accounts).
    prisma.auditLog.groupBy({ by: ["userId"], where: { action: "LOGIN_SUCCEEDED" }, _max: { createdAt: true } }),
    prisma.department.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
  ]);
  const lastSignIn = Object.fromEntries(signIns.filter((r) => r.userId).map((r) => [r.userId!, r._max.createdAt?.toISOString() ?? null]));
  return (
    <>
      <PageHeader eyebrow="Administration" title="Staff and facility settings" />
      <SettingsForms meId={me.id} settings={{ name: s.name, address: s.address, phone: s.phone, email: s.email, gstin: s.gstin, registrationNo: s.registrationNo, timezone: s.timezone, currency: s.currency, invoicePrefix: s.invoicePrefix, receiptPrefix: s.receiptPrefix }} users={users.map(({ doctor, ...u }) => ({ ...u, doctor: doctor ? { department: doctor.department.name, room: doctor.room, fee: String(doctor.consultationFee / 100), qualification: doctor.qualification } : null }))} departments={departments.map((d) => d.name)} lastSignIn={lastSignIn} timezone={s.timezone} />
    </>
  );
}
