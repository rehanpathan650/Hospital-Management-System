import { notFound } from "next/navigation";
import type { ChargeCategory } from "@prisma/client";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/hms";
import { summarizeInvoice } from "@/lib/billing";
import { bpsToPercent, formatMoney } from "@/lib/money";
import { amountInWords, Letterhead, PrintToolbar } from "../../print-kit";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

const CAT: Record<ChargeCategory, string> = { CONSULTATION: "Consultation", LAB: "Laboratory", PHARMACY: "Pharmacy", BED: "Inpatient bed", PROCEDURE: "Procedures and services", ADJUSTMENT: "Adjustments" };
const METHOD: Record<string, string> = { CASH: "Cash", CARD: "Card", UPI: "UPI", BANK_TRANSFER: "Bank transfer", INSURANCE: "Insurance" };

export default async function PrintInvoice({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("billing.view");
  const { id } = await params;
  const inv = await prisma.invoice.findUnique({ where: { id }, include: { patient: true, lines: { where: { void: false }, orderBy: { createdAt: "asc" } }, payments: { orderBy: { createdAt: "asc" } }, encounter: { select: { type: true, startedAt: true, doctor: { select: { user: { select: { name: true } }, department: { select: { name: true } } } } } } } });
  if (!inv) notFound();
  await audit(prisma, { userId: user.id, action: "INVOICE_PRINTED", entityType: "Invoice", entityId: id });
  const s = await getSettings();
  const sum = summarizeInvoice(inv.lines, inv.payments);
  const dt = new Intl.DateTimeFormat("en-IN", { timeZone: s.timezone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const d = new Intl.DateTimeFormat("en-IN", { timeZone: s.timezone, day: "numeric", month: "short", year: "numeric" });
  const cats = (Object.keys(CAT) as ChargeCategory[]).filter((c) => inv.lines.some((l) => l.category === c));
  const paid = sum.balance <= 0 && sum.total > 0;
  let n = 0;

  return (
    <div className="min-h-dvh bg-paper-200 pb-10 print:bg-white print:pb-0">
      {/* A4 with modest margins; keep the status stamp's colour when printing in colour. */}
      <style>{`@page { size: A4; margin: 14mm 14mm 16mm; } @media print { .stamp { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
      <PrintToolbar back={`/billing/${inv.id}`} backLabel="Back to invoice" note={paid ? "Paid in full. Prints on A4." : `${formatMoney(sum.balance)} still due. Prints on A4.`} />
      <article className="mx-auto w-full max-w-[210mm] bg-white px-[14mm] py-[14mm] text-[13px] leading-snug text-ink-900 shadow-[0_2px_24px_rgba(15,31,54,0.12)] print:max-w-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-navy-900 pb-5">
          <Letterhead s={s} />
          <div className="text-right">
            <p className="text-[15px] font-bold">Tax invoice</p>
            <p className="token-face tnum text-[22px] leading-tight">{inv.number}</p>
            <p className="tnum text-[12px] text-ink-700">Issued {dt.format(inv.createdAt)}</p>
            <p className={`stamp mt-2 inline-block rounded border-2 px-2 py-0.5 text-[12px] font-bold ${paid ? "border-ok text-ok" : "border-alert text-alert"}`}>{paid ? "PAID" : `BALANCE DUE ${formatMoney(sum.balance)}`}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-6 border-b border-line py-4">
          <div>
            <p className="text-[12px] font-bold text-ink-500">Bill to</p>
            <p className="text-[16px] font-bold">{inv.patient.firstName} {inv.patient.lastName}</p>
            <p>MRN <span className="token-face">{inv.patient.mrn}</span></p>
            <p className="tnum">{inv.patient.phone}</p>
            {inv.patient.address && <p className="text-ink-700">{inv.patient.address}</p>}
          </div>
          {inv.encounter && (
            <div>
              <p className="text-[12px] font-bold text-ink-500">Visit</p>
              <p className="text-[15px] font-semibold">{inv.encounter.type === "OPD" ? "Outpatient visit" : "Inpatient stay"}</p>
              <p className="tnum">{d.format(inv.encounter.startedAt)}</p>
              <p>{inv.encounter.doctor.user.name}, {inv.encounter.doctor.department.name}</p>
            </div>
          )}
        </section>

        <table className="tnum mt-4 w-full border-collapse">
          <thead>
            <tr className="border-y-2 border-navy-900 text-left text-[12px]">
              <th className="w-8 py-2 font-bold">No.</th>
              <th className="py-2 font-bold">Description</th>
              <th className="py-2 text-right font-bold">Qty</th>
              <th className="py-2 text-right font-bold">Rate</th>
              <th className="py-2 text-right font-bold">GST</th>
              <th className="py-2 text-right font-bold">Amount</th>
            </tr>
          </thead>
          {cats.map((c) => (
            <tbody key={c} className="break-inside-avoid">
              <tr><th colSpan={6} className="pb-1 pt-3 text-left text-[12px] font-bold text-ink-700">{CAT[c]}</th></tr>
              {inv.lines.filter((l) => l.category === c).map((l) => (
                <tr key={l.id} className="border-b border-line align-top">
                  <td className="py-1.5 text-ink-500">{++n}</td>
                  <td className="py-1.5 pr-3">{l.description}<span className="block text-[11px] text-ink-500">{d.format(l.createdAt)}</span></td>
                  <td className="py-1.5 text-right">{l.quantity}</td>
                  <td className="py-1.5 text-right">{formatMoney(l.unitPrice)}</td>
                  <td className="py-1.5 text-right">{l.taxAmount ? <>{formatMoney(l.taxAmount)}<span className="block text-[11px] text-ink-500">{bpsToPercent(l.taxBps)}</span></> : "—"}</td>
                  <td className="py-1.5 text-right font-semibold">{formatMoney(l.amount + l.taxAmount)}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>

        <section className="mt-5 grid grid-cols-[minmax(0,1fr)_300px] gap-8 break-inside-avoid">
          <div className="self-end">
            <p className="text-[12px] font-bold text-ink-500">Amount in words</p>
            <p className="font-semibold">{amountInWords(sum.total)}</p>
            {inv.payments.length > 0 && (
              <>
                <p className="mt-3 text-[12px] font-bold text-ink-500">Payments received</p>
                <ul className="tnum text-[12px]">
                  {inv.payments.map((p) => <li key={p.id}>{d.format(p.createdAt)}: {p.kind === "PAYMENT" ? "paid" : "refunded"} {formatMoney(p.amount)} by {METHOD[p.method] ?? p.method}, receipt <span className="token-face">{p.receiptNumber}</span></li>)}
                </ul>
              </>
            )}
          </div>
          <table className="tnum w-full">
            <tbody>
              <tr><td className="py-0.5 text-ink-700">Subtotal</td><td className="text-right">{formatMoney(sum.subtotal)}</td></tr>
              {sum.adjustments !== 0 && <tr><td className="py-0.5 text-ink-700">Discounts and adjustments</td><td className="text-right">{formatMoney(sum.adjustments)}</td></tr>}
              <tr><td className="py-0.5 text-ink-700">GST</td><td className="text-right">{formatMoney(sum.tax)}</td></tr>
              <tr className="border-t-2 border-navy-900 text-[15px] font-bold"><td className="py-1.5">Total</td><td className="text-right">{formatMoney(sum.total)}</td></tr>
              <tr><td className="py-0.5 text-ink-700">Paid</td><td className="text-right">−{formatMoney(sum.paid)}</td></tr>
              {sum.refunded > 0 && <tr><td className="py-0.5 text-ink-700">Refunded</td><td className="text-right">+{formatMoney(sum.refunded)}</td></tr>}
              <tr className="border-y-2 border-navy-900 text-[17px] font-bold"><td className="py-2">{sum.balance < 0 ? "Advance held" : "Balance due"}</td><td className="token-face text-right">{formatMoney(Math.abs(sum.balance))}</td></tr>
            </tbody>
          </table>
        </section>

        <footer className="mt-10 border-t border-line pt-3 text-[11px] text-ink-500">
          <p>This is a computer-generated invoice and does not need a signature. All amounts are in Indian rupees. Clinical details are not included on billing documents.</p>
          <p className="tnum mt-1">Printed {dt.format(new Date())}</p>
        </footer>
      </article>
    </div>
  );
}
