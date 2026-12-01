import { requirePage } from "@/lib/auth";
import { today } from "@/lib/hms";
import { PageHeader } from "@/components/page-header";
import { FindOrRegister } from "@/components/patients/find-first";

export const metadata = { title: "Find or register patient" };

export default async function NewPatient({ searchParams }: { searchParams: Promise<{ return?: string; q?: string }> }) {
  await requirePage("patient.register");
  const sp = await searchParams;
  const ret = sp.return && sp.return.startsWith("/") && !sp.return.startsWith("//") ? sp.return : null;
  return (
    <>
      <PageHeader eyebrow="Front desk" title="Find or register patient" />
      <div className="w-full px-4 py-5 md:px-8">
        <FindOrRegister today={await today()} returnTo={ret} initialQ={(sp.q ?? "").slice(0, 80)} />
      </div>
    </>
  );
}
