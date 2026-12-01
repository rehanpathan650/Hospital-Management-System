import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/hms";
import { summarizeInvoice } from "@/lib/billing";
import { toISO } from "@/lib/dates";
import { InvoiceWorkspace } from "@/components/billing/invoice";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("billing.view");
  const { id } = await params;
  const s = await getSettings();
  // Billing view selects encounter metadata only — never notes, vitals or results.
  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: {
      patient: true,
      lines: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "asc" } },
      encounter: { select: { id: true, type: true, status: true, startedAt: true, closedAt: true, doctor: { select: { user: { select: { name: true } }, department: { select: { name: true } } } }, admission: { select: { admittedAt: true, dischargedAt: true, status: true } } } },
    },
  });
  if (!inv) notFound();
  await audit(prisma, { userId: user.id, action: "INVOICE_VIEWED", entityType: "Invoice", entityId: id });
  const users = await prisma.user.findMany({ select: { id: true, name: true } });
  const nameOf = (u: string | null) => users.find((x) => x.id === u)?.name ?? "—";
  return (
    <InvoiceWorkspace
      timezone={s.timezone}
      caps={{ pay: can(user.role, "billing.payment"), refund: can(user.role, "billing.refund"), adjust: can(user.role, "billing.adjust"), charge: can(user.role, "billing.charge") }}
      inv={{
        id: inv.id, number: inv.number, status: inv.status, createdAt: inv.createdAt.toISOString(),
        patient: { id: inv.patient.id, name: `${inv.patient.firstName} ${inv.patient.lastName}`.trim(), mrn: inv.patient.mrn, phone: inv.patient.phone, dob: toISO(inv.patient.dob) },
        encounter: inv.encounter ? { type: inv.encounter.type, status: inv.encounter.status, startedAt: inv.encounter.startedAt.toISOString(), closedAt: inv.encounter.closedAt?.toISOString() ?? null, doctor: inv.encounter.doctor.user.name, department: inv.encounter.doctor.department.name, inpatient: inv.encounter.admission?.status ?? null } : null,
        lines: inv.lines.map((l) => ({ id: l.id, category: l.category, description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, amount: l.amount, taxBps: l.taxBps, taxAmount: l.taxAmount, void: l.void, createdAt: l.createdAt.toISOString() })),
        payments: inv.payments.map((p) => ({ id: p.id, kind: p.kind, method: p.method, amount: p.amount, reference: p.reference, reason: p.reason, receipt: p.receiptNumber, by: nameOf(p.receivedById), at: p.createdAt.toISOString() })),
        summary: summarizeInvoice(inv.lines, inv.payments),
      }}
    />
  );
}
