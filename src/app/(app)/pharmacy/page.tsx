import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { addDays, fromISO, hotelToday, toISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { PharmacyDesk } from "@/components/pharmacy/desk";

export const metadata = { title: "Pharmacy" };
export const dynamic = "force-dynamic";

export default async function PharmacyPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePage("pharmacy.queue");
  const sp = await searchParams;
  const s = await getSettings();
  const today = hotelToday(s.timezone);
  const [rxs, recent, drugs] = await Promise.all([
    prisma.prescription.findMany({ where: { status: "AUTHORIZED" }, include: { patient: true, items: { include: { drug: true } }, encounter: { include: { doctor: { include: { user: true } } } } }, orderBy: { authorizedAt: "asc" } }),
    prisma.dispensation.findMany({ include: { prescription: { include: { patient: true } }, lines: { include: { batch: { include: { drug: true } } } } }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.drug.findMany({ include: { batches: { orderBy: { expiry: "asc" } } }, orderBy: { name: "asc" } }),
  ]);
  const inDate = (b: { expiry: Date; quantity: number }) => b.expiry > fromISO(today) && b.quantity > 0;
  const stockOf = (drugId: string) => drugs.find((d) => d.id === drugId)?.batches.filter(inDate).reduce((a, b) => a + b.quantity, 0) ?? 0;
  return (
    <>
      <PageHeader eyebrow="Pharmacy" title="Dispensing" />
      <PharmacyDesk
        tab={sp.tab === "stock" ? "stock" : "queue"}
        today={today}
        soon={addDays(today, 60)}
        timezone={s.timezone}
        canDispense={can(user.role, "pharmacy.dispense")}
        canStock={can(user.role, "pharmacy.stock")}
        queue={rxs.map((r) => ({
          id: r.id, authorizedAt: r.authorizedAt?.toISOString() ?? null, patient: `${r.patient.firstName} ${r.patient.lastName}`.trim(), mrn: r.patient.mrn, allergies: r.patient.allergies, doctor: r.encounter.doctor.user.name,
          items: r.items.map((i) => ({ id: i.id, drug: `${i.drug.name} ${i.drug.strength} ${i.drug.form}`, dose: i.dose, frequency: i.frequency, durationDays: i.durationDays, quantity: i.quantity, instructions: i.instructions, stock: stockOf(i.drugId), unitPrice: i.drug.unitPrice })),
        }))}
        recent={recent.map((d) => ({ id: d.id, at: d.createdAt.toISOString(), patient: `${d.prescription.patient.firstName} ${d.prescription.patient.lastName}`.trim(), lines: d.lines.map((l) => `${l.batch.drug.name} ×${l.quantity} (batch ${l.batch.batchNo})`) }))}
        drugs={drugs.map((d) => ({ id: d.id, label: `${d.name} ${d.strength} ${d.form}`, unitPrice: d.unitPrice, batches: d.batches.map((b) => ({ id: b.id, batchNo: b.batchNo, expiry: toISO(b.expiry), quantity: b.quantity })) }))}
      />
    </>
  );
}
