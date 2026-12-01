import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { summarizeInvoice } from "@/lib/billing";
import { formatMoney } from "@/lib/money";
import { amountInWords, Letterhead, PrintToolbar } from "../../print-kit";

export const metadata = { title: "Receipt" };
export const dynamic = "force-dynamic";

const METHOD: Record<string, string> = { CASH: "Cash", CARD: "Card", UPI: "UPI", BANK_TRANSFER: "Bank transfer", INSURANCE: "Insurance" };

export default async function PrintReceipt({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("billing.view");
  const { id } = await params;
  const p = await prisma.payment.findUnique({ where: { id }, include: { invoice: { include: { patient: true, lines: true, payments: true } } } });
  if (!p) notFound();
  const s = await getSettings();
  await audit(prisma, { userId: user.id, action: "RECEIPT_PRINTED", entityType: "Payment", entityId: id });
  const users = await prisma.user.findUnique({ where: { id: p.receivedById }, select: { name: true } });
  // Balance after this payment: only payments up to and including this one.
  const upto = p.invoice.payments.filter((x) => x.createdAt <= p.createdAt);
  const sum = summarizeInvoice(p.invoice.lines, upto);
  const dt = new Intl.DateTimeFormat("en-IN", { timeZone: s.timezone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const refund = p.kind !== "PAYMENT";

  return (
    <div className="min-h-dvh bg-paper-200 pb-10 print:bg-white print:pb-0">
      <style>{`@page { size: A5; margin: 10mm; }`}</style>
      <PrintToolbar back={`/billing/${p.invoiceId}`} backLabel="Back to invoice" note="Prints on A5 (half an A4 sheet)." />
      <article className="mx-auto w-full max-w-[148mm] bg-white px-[10mm] py-[10mm] text-[13px] leading-snug text-ink-900 shadow-[0_2px_24px_rgba(15,31,54,0.12)] print:max-w-none print:p-0 print:shadow-none">
        <header className="border-b-2 border-navy-900 pb-4"><Letterhead s={s} compact /></header>
        <div className="flex items-baseline justify-between gap-4 pt-4">
          <p className="text-[18px] font-bold">{refund ? "Refund voucher" : "Payment receipt"}</p>
          <p className="token-face tnum text-[16px]">{p.receiptNumber}</p>
        </div>
        <p className="tnum text-[12px] text-ink-700">{dt.format(p.createdAt)}</p>

        <div className="my-4 rounded-lg border-2 border-navy-900 px-4 py-3 text-center">
          <p className="text-[12px] font-bold text-ink-500">{refund ? "Amount refunded" : "Amount received"}</p>
          <p className="token-face tnum text-[34px] leading-tight">{formatMoney(p.amount)}</p>
          <p className="text-[12px] font-semibold">{amountInWords(p.amount)}</p>
        </div>

        <dl className="tnum grid grid-cols-[110px_minmax(0,1fr)] gap-y-1">
          <dt className="text-ink-500">{refund ? "Paid to" : "Received from"}</dt><dd className="font-semibold">{p.invoice.patient.firstName} {p.invoice.patient.lastName}</dd>
          <dt className="text-ink-500">MRN</dt><dd className="token-face">{p.invoice.patient.mrn}</dd>
          <dt className="text-ink-500">Against invoice</dt><dd className="token-face">{p.invoice.number}</dd>
          <dt className="text-ink-500">Method</dt><dd>{METHOD[p.method] ?? p.method}{p.reference ? `, ref. ${p.reference}` : ""}</dd>
          {p.reason && <><dt className="text-ink-500">Reason</dt><dd>{p.reason}</dd></>}
          <dt className="text-ink-500">{refund ? "Refunded by" : "Received by"}</dt><dd>{users?.name ?? "—"}</dd>
        </dl>

        <dl className="tnum mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-y-1 border-t border-line pt-3">
          <dt className="text-ink-700">Invoice total</dt><dd>{formatMoney(sum.total)}</dd>
          <dt className="font-bold">{sum.balance < 0 ? "Advance held after this " : "Balance after this "}{refund ? "refund" : "payment"}</dt><dd className="token-face text-[15px]">{formatMoney(Math.abs(sum.balance))}</dd>
        </dl>

        <footer className="mt-6 border-t border-line pt-3 text-center text-[11px] text-ink-500">
          <p>Thank you. Please keep this {refund ? "voucher" : "receipt"} for your records.</p>
          <p>Computer-generated; no signature needed.</p>
        </footer>
      </article>
    </div>
  );
}
