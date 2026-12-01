import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { PageHeader } from "@/components/page-header";
import { LabQueue } from "@/components/lab/queue";

export const metadata = { title: "Lab" };
export const dynamic = "force-dynamic";

export default async function LabPage({ searchParams }: { searchParams: Promise<{ status?: string; open?: string }> }) {
  const user = await requirePage("lab.queue");
  const sp = await searchParams;
  const s = await getSettings();
  const orders = await prisma.labOrder.findMany({
    where: { OR: [{ status: { in: ["ORDERED", "SAMPLE_COLLECTED", "PROCESSING"] } }, { status: "VERIFIED", verifiedAt: { gte: new Date(Date.now() - 24 * 3600_000) } }] },
    include: { test: true, patient: true, encounter: { include: { doctor: { include: { user: true } } } } },
    orderBy: [{ orderedAt: "asc" }],
  });
  // Lab staff see what they need: patient identity, test, ordering doctor. No clinical notes.
  return (
    <>
      <PageHeader eyebrow="Laboratory" title="Lab queue" />
      <LabQueue
        timezone={s.timezone}
        canProcess={can(user.role, "lab.process")}
        canVerify={can(user.role, "lab.verify")}
        initialStatus={sp.status ?? ""}
        orders={orders.map((o) => ({
          id: o.id, status: o.status, priority: o.priority, orderedAt: o.orderedAt.toISOString(), collectedAt: o.collectedAt?.toISOString() ?? null, processingAt: o.processingAt?.toISOString() ?? null,
          verifiedAt: o.verifiedAt?.toISOString() ?? null, value: o.resultValue, flag: o.flag, note: o.resultNote, unit: o.resultUnit ?? o.test.unit, refRange: o.refRange ?? o.test.refRange,
          test: o.test.name, code: o.test.code, sampleType: o.test.sampleType, patient: `${o.patient.firstName} ${o.patient.lastName}`.trim(), mrn: o.patient.mrn, doctor: o.encounter.doctor.user.name,
        }))}
      />
    </>
  );
}
