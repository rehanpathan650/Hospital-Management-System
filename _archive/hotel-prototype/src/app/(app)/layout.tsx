import { requirePage } from "@/lib/auth";
import { getSettings } from "@/lib/services";
import { Sidebar } from "@/components/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePage();
  const settings = await getSettings();
  return (
    <div className="flex min-h-dvh">
      <Sidebar user={{ name: user.name, role: user.role }} hotel={settings.name} />
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">{children}</div>
    </div>
  );
}
