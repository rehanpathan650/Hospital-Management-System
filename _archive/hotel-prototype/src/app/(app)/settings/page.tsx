import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/services";
import { PageHeader } from "@/components/page-header";
import { SettingsForms } from "@/components/settings-forms";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await requirePage("settings.manage");
  const [s, users] = await Promise.all([getSettings(), prisma.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }], select: { id: true, name: true, email: true, role: true, active: true } })]);
  return (
    <>
      <PageHeader eyebrow="Manager" title="Hotel settings" />
      <SettingsForms meId={me.id} settings={s} users={users} />
    </>
  );
}
