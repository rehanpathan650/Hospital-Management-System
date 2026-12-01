import { currentHospitalId } from "./db";
import type { ChargeCategory, InvoiceLine, Payment, Prisma } from "@prisma/client";
import { taxFor } from "./money";

type Tx = Prisma.TransactionClient;

export type InvoiceSummary = {
  subtotal: number;
  adjustments: number;
  tax: number;
  total: number;
  paid: number;
  refunded: number;
  balance: number;
  byCategory: Partial<Record<ChargeCategory, number>>;
};

export function summarizeInvoice(lines: Pick<InvoiceLine, "category" | "amount" | "taxAmount" | "void">[], payments: Pick<Payment, "kind" | "amount">[]): InvoiceSummary {
  let subtotal = 0, adjustments = 0, tax = 0;
  const byCategory: InvoiceSummary["byCategory"] = {};
  for (const l of lines) {
    if (l.void) continue;
    if (l.category === "ADJUSTMENT") adjustments += l.amount;
    else subtotal += l.amount;
    tax += l.taxAmount;
    byCategory[l.category] = (byCategory[l.category] ?? 0) + l.amount + l.taxAmount;
  }
  let paid = 0, refunded = 0;
  for (const p of payments) {
    if (p.kind === "PAYMENT") paid += p.amount;
    else refunded += p.amount;
  }
  const total = subtotal + adjustments + tax;
  return { subtotal, adjustments, tax, total, paid, refunded, balance: total - paid + refunded, byCategory };
}

export async function nextNumber(tx: Tx, kind: "mrn" | "invoice" | "receipt") {
  const field = kind === "mrn" ? "mrnCounter" : kind === "invoice" ? "invoiceCounter" : "receiptCounter";
  // Numbers (MRN, invoice, receipt) run per hospital: each has its own counters and prefixes.
  const s = await tx.facilitySettings.update({ where: { hospitalId: await currentHospitalId() }, data: { [field]: { increment: 1 } } });
  const prefix = kind === "mrn" ? s.mrnPrefix : kind === "invoice" ? s.invoicePrefix : s.receiptPrefix;
  return `${prefix}-${(s as unknown as Record<string, number>)[field]}`;
}

/** The single open invoice for an encounter, created on first charge. */
export async function ensureInvoice(tx: Tx, patientId: string, encounterId: string) {
  const existing = await tx.invoice.findUnique({ where: { encounterId } });
  if (existing) {
    if (existing.status === "PAID") await tx.invoice.update({ where: { id: existing.id }, data: { status: "OPEN" } });
    return existing;
  }
  return tx.invoice.create({ data: { number: await nextNumber(tx, "invoice"), patientId, encounterId } });
}

/** Post an automatic charge. sourceKey is unique, so the same item can't be billed twice. */
export async function postCharge(
  tx: Tx,
  invoiceId: string,
  c: { category: ChargeCategory; description: string; quantity?: number; unitPrice: number; taxBps?: number; sourceKey?: string; createdById?: string },
) {
  const quantity = c.quantity ?? 1;
  const amount = quantity * c.unitPrice;
  const bps = c.taxBps ?? 0;
  const line = await tx.invoiceLine.create({
    data: { invoiceId, category: c.category, description: c.description, quantity, unitPrice: c.unitPrice, taxBps: bps, amount, taxAmount: taxFor(amount, bps), sourceKey: c.sourceKey, createdById: c.createdById },
  });
  await tx.invoice.update({ where: { id: invoiceId }, data: { status: "OPEN" } });
  return line;
}
