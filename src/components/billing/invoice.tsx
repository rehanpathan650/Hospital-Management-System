"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, IndianRupee, Percent, Plus, Printer, ReceiptText, Undo2, CheckCircle2, Lock } from "lucide-react";
import type { ChargeCategory, InvoiceStatus, PaymentKind, PaymentMethod } from "@prisma/client";
import { AnimatePresence, motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ConfirmBadge, useMotionPresets } from "@/components/motion";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/form";
import { Chip, INVOICE } from "@/components/status";
import { useAction } from "@/components/use-action";
import { adjustmentAction, paymentAction, refundAction } from "@/app/actions";
import { bpsToPercent, formatMoney } from "@/lib/money";
import type { InvoiceSummary } from "@/lib/billing";
import { cn } from "@/lib/utils";

type Line = { id: string; category: ChargeCategory; description: string; quantity: number; unitPrice: number; amount: number; taxBps: number; taxAmount: number; void: boolean; createdAt: string };
type Pay = { id: string; kind: PaymentKind; method: PaymentMethod; amount: number; reference: string | null; reason: string | null; receipt: string; by: string; at: string };
type Inv = {
  id: string; number: string; status: InvoiceStatus; createdAt: string;
  patient: { id: string; name: string; mrn: string; phone: string; dob: string };
  encounter: { type: string; status: string; startedAt: string; closedAt: string | null; doctor: string; department: string; inpatient: string | null } | null;
  lines: Line[]; payments: Pay[]; summary: InvoiceSummary;
};

const CAT: Record<ChargeCategory, string> = { CONSULTATION: "Consultation", LAB: "Laboratory", PHARMACY: "Pharmacy", BED: "Inpatient bed", PROCEDURE: "Procedures & services", ADJUSTMENT: "Adjustments" };
const METHODS: { v: PaymentMethod; l: string }[] = [{ v: "CASH", l: "Cash" }, { v: "UPI", l: "UPI" }, { v: "CARD", l: "Card" }, { v: "BANK_TRANSFER", l: "Bank transfer" }, { v: "INSURANCE", l: "Insurance / TPA" }];

export function InvoiceWorkspace({ inv, caps, timezone }: { inv: Inv; caps: { pay: boolean; refund: boolean; adjust: boolean; charge: boolean }; timezone: string }) {
  const [dialog, setDialog] = React.useState<null | "pay" | "refund" | "discount" | "charge">(null);
  const [lastReceipt, setLastReceipt] = React.useState<{ id: string; receipt: string } | null>(null);
  const m = useMotionPresets();
  const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: timezone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const s = inv.summary;
  const cats = (Object.keys(CAT) as ChargeCategory[]).filter((c) => inv.lines.some((l) => l.category === c));
  const settled = s.balance === 0 && s.total > 0;

  return (
    <div className="flex flex-col">
      <header className="z-20 border-b border-line bg-paper-50/95 backdrop-blur md:sticky md:top-0" aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 md:px-6">
          <Button size="icon" variant="ghost" asChild><Link href="/billing" aria-label="Back to billing desk"><ArrowLeft /></Link></Button>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-teal-700">Invoice <span className="token-face tnum">{inv.number}</span></div>
            <h1 className="break-words text-[26px] font-bold tracking-[-0.015em]">{inv.patient.name}</h1>
            <p className="tnum text-sm text-ink-500">{inv.patient.mrn} · {inv.patient.phone}{inv.encounter ? ` · ${inv.encounter.type} ${fmt.format(new Date(inv.encounter.startedAt))} · ${inv.encounter.doctor}` : ""}</p>
          </div>
          <Chip s={INVOICE[inv.status]} />
        </div>
        {/* Common actions in a fixed position */}
        <div className="flex flex-wrap gap-2 px-4 pb-3 md:px-6">
          {caps.adjust && <Button disabled={s.balance <= 0} onClick={() => setDialog("discount")}><Percent /> Discount</Button>}
          {caps.charge && <Button onClick={() => setDialog("charge")}><Plus /> Add charge</Button>}
          {caps.refund && <Button variant="ghost" disabled={s.paid - s.refunded <= 0} onClick={() => setDialog("refund")}><Undo2 /> Refund</Button>}
          <Button asChild variant="ghost" className="ml-auto"><a href={`/print/invoice/${inv.id}`} target="_blank"><Printer /> Print invoice</a></Button>
        </div>
      </header>

      <AnimatePresence initial={false}>
      {lastReceipt && (
        <motion.div key={lastReceipt.id} {...m.confirm} role="status" className="mx-4 mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-ok/30 bg-ok-bg px-4 py-3 md:mx-6">
          <CheckCircle2 className="size-5 text-ok" aria-hidden />
          <span className="flex-1 text-sm"><b>Payment recorded.</b> Receipt <span className="font-mono">{lastReceipt.receipt}</span>{settled ? " — invoice fully settled." : ""}</span>
          <Button size="sm" asChild><a href={`/print/receipt/${lastReceipt.id}`} target="_blank"><ReceiptText /> Print receipt</a></Button>
        </motion.div>
      )}
      </AnimatePresence>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 py-5 md:px-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="items-h" className="min-w-0 self-start rounded-xl border border-line bg-paper-50">
          <h2 id="items-h" className="flex items-baseline justify-between border-b border-line px-4 py-3 text-lg font-bold">Itemised charges<span className="tnum text-sm font-normal text-ink-500">{inv.lines.filter((l) => !l.void).length === 1 ? "1 item" : `${inv.lines.filter((l) => !l.void).length} items`}</span></h2>
          <div className="overflow-x-auto">
            <table className="tnum w-full min-w-[600px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-500"><th className="px-4 py-2 font-medium">Item</th><th className="pl-3 text-right font-medium">Qty</th><th className="pl-4 text-right font-medium">Rate</th><th className="pl-4 text-right font-medium">Amount</th><th className="pl-4 text-right font-medium">GST</th><th className="px-4 text-right font-medium">Total</th></tr></thead>
              {cats.map((c) => (
                <tbody key={c}>
                  <tr><th colSpan={6} className="bg-paper-100 px-4 py-1.5 text-left text-sm font-bold text-ink-700">{CAT[c]}</th></tr>
                  {inv.lines.filter((l) => l.category === c).map((l) => (
                    <tr key={l.id} className={cn("border-b border-line", l.void && "text-ink-400 line-through")}>
                      <td className="px-4 py-2.5 font-medium">{l.description}<span className="block text-xs text-ink-500">{fmt.format(new Date(l.createdAt))}</span></td>
                      <td className="pl-3 text-right">{l.quantity}</td>
                      <td className="pl-4 text-right">{formatMoney(l.unitPrice)}</td>
                      <td className={cn("pl-4 text-right", l.amount < 0 && "text-ok")}>{formatMoney(l.amount)}</td>
                      <td className="pl-4 text-right text-ink-500">{l.taxAmount ? `${formatMoney(l.taxAmount)} (${bpsToPercent(l.taxBps)})` : "—"}</td>
                      <td className={cn("token-face px-4 text-right text-[15px]", l.amount < 0 && "text-ok")}>{formatMoney(l.amount + l.taxAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
              {inv.lines.length === 0 && <tbody><tr><td colSpan={6} className="px-4 py-6 text-center text-ink-500">No charges yet.</td></tr></tbody>}
            </table>
          </div>
          <p className="flex items-center gap-1.5 border-t border-line px-4 py-2 text-xs text-ink-500"><Lock className="size-3.5" aria-hidden />Clinical notes are not shown in billing.</p>
        </section>

        <aside className="order-first flex min-w-0 flex-col gap-4 lg:sticky lg:top-[120px] lg:order-none lg:self-start">
          <section aria-labelledby="sum-h" aria-live="polite" className="overflow-hidden rounded-xl bg-navy-900 text-white">
            <div className="px-5 pb-4 pt-4">
              <h2 id="sum-h" className="flex items-center justify-between text-sm font-semibold text-navy-300">{s.balance > 0 ? "Balance due" : s.balance < 0 ? "Advance held" : settled ? "Settled" : "Balance"}{lastReceipt && <ConfirmBadge show label="Payment confirmed" />}</h2>
              <motion.p key={s.balance} {...(lastReceipt ? m.confirm : {})} className={cn("token-face tnum mt-1 text-[40px] leading-none", s.balance > 0 ? "text-white" : "text-teal-100")}>{formatMoney(Math.abs(s.balance))}</motion.p>
              {caps.pay && s.balance > 0 && <Button variant="primary" size="lg" className="mt-4 w-full" onClick={() => setDialog("pay")}><IndianRupee /> Record payment</Button>}
            </div>
            <dl className="tnum space-y-1.5 border-t border-navy-800 bg-navy-950/40 px-5 py-4 text-sm">
              {cats.filter((c) => c !== "ADJUSTMENT").map((c) => <div key={c} className="flex justify-between text-navy-300"><dt>{CAT[c]}</dt><dd className="token-face">{formatMoney(s.byCategory[c] ?? 0)}</dd></div>)}
              {s.adjustments !== 0 && <div className="flex justify-between text-teal-100"><dt>Adjustments</dt><dd className="token-face">{formatMoney(s.adjustments)}</dd></div>}
              <div className="flex justify-between text-navy-300"><dt>Includes GST</dt><dd className="token-face">{formatMoney(s.tax)}</dd></div>
              <div className="flex justify-between border-t border-navy-800 pt-2 font-semibold"><dt>Total</dt><dd className="token-face">{formatMoney(s.total)}</dd></div>
              <div className="flex justify-between"><dt>Paid</dt><dd className="token-face">−{formatMoney(s.paid)}</dd></div>
              {s.refunded > 0 && <div className="flex justify-between"><dt>Refunded</dt><dd className="token-face">+{formatMoney(s.refunded)}</dd></div>}
            </dl>
          </section>
          <section aria-labelledby="pay-h" className="rounded-xl border border-line bg-paper-50 p-4">
            <h2 id="pay-h" className="mb-2 font-bold">Payments and refunds</h2>
            {inv.payments.length === 0 ? <p className="text-sm text-ink-500">No payments yet.</p> : (
              <ul className="space-y-2 text-sm">
                {inv.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-2 rounded-md border border-line px-3 py-2">
                    <div className="min-w-0">
                      <div className="font-medium">{p.kind === "PAYMENT" ? "Payment" : "Refund"} · {METHODS.find((m) => m.v === p.method)?.l}</div>
                      <div className="tnum text-xs text-ink-500">{fmt.format(new Date(p.at))} · {p.by}{p.reference ? ` · ${p.reference}` : ""}</div>
                      {p.reason && <div className="text-xs text-ink-500">{p.reason}</div>}
                      <a href={`/print/receipt/${p.id}`} target="_blank" className="font-mono text-xs text-teal-700 hover:underline">{p.receipt}</a>
                    </div>
                    <span className={cn("token-face tnum text-[15px]", p.kind === "PAYMENT" ? "text-ok" : "text-alert")}>{p.kind === "PAYMENT" ? "" : "−"}{formatMoney(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {dialog === "pay" && <PayDialog inv={inv} onClose={() => setDialog(null)} onPaid={(r) => { setLastReceipt(r); setDialog(null); }} />}
      {dialog === "refund" && <RefundDialog inv={inv} onClose={() => setDialog(null)} />}
      {(dialog === "discount" || dialog === "charge") && <AdjustDialog inv={inv} kind={dialog === "discount" ? "DISCOUNT" : "PROCEDURE"} onClose={() => setDialog(null)} />}
    </div>
  );
}

const rupees = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");

function PayDialog({ inv, onClose, onPaid }: { inv: Inv; onClose: () => void; onPaid: (r: { id: string; receipt: string }) => void }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ method: "CASH", amount: rupees(inv.summary.balance), reference: "" });
  // One key per dialog: a double-click or network retry can't record the payment twice.
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Record payment" description={`${inv.patient.name} · ${formatMoney(inv.summary.balance)} due`}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => paymentAction(inv.id, { ...f, idempotencyKey }), { onSuccess: (d) => onPaid({ id: d.paymentId, receipt: d.receipt }) }); }}>
          <div role="radiogroup" aria-label="Method" className="grid grid-cols-3 gap-1.5">
            {METHODS.map((m) => <button type="button" role="radio" aria-checked={f.method === m.v} key={m.v} onClick={() => setF({ ...f, method: m.v })} className={cn("h-11 rounded-lg border-2 px-2 text-sm font-semibold", f.method === m.v ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-white hover:border-ink-400")}>{m.l}</button>)}
          </div>
          <Field label="Amount" htmlFor="pay-a" hint="Enter less than the balance for a partial payment.">
            <div className="flex gap-2">
              <div className="relative flex-1"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-ink-500">₹</span><Input id="pay-a" inputMode="decimal" required className="token-face h-12 pl-8 text-xl" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus /></div>
              <Button type="button" variant="secondary" className="h-12" onClick={() => setF({ ...f, amount: rupees(inv.summary.balance) })}>Full balance</Button>
            </div>
          </Field>
          {f.method !== "CASH" && <Field label="Reference" htmlFor="pay-r" hint="UPI ref, card slip, UTR or claim number — never a card number."><Input id="pay-r" required autoComplete="off" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>}
          <FormError message={error} />
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>Record & issue receipt</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RefundDialog({ inv, onClose }: { inv: Inv; onClose: () => void }) {
  const { exec, pending, error } = useAction();
  const max = inv.summary.paid - inv.summary.refunded;
  const [f, setF] = React.useState({ method: "CASH", amount: "", reference: "", reason: "" });
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Refund" description={`Up to ${formatMoney(max)} can be refunded. Refunds are audited.`}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => refundAction(inv.id, { ...f, idempotencyKey }), { onSuccess: onClose }); }}>
          <Field label="Method" htmlFor="rf-m"><Select id="rf-m" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{METHODS.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}</Select></Field>
          <Field label="Amount (₹)" htmlFor="rf-a"><Input id="rf-a" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Reference" htmlFor="rf-ref"><Input id="rf-ref" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
          <Field label="Reason" htmlFor="rf-why"><Input id="rf-why" required value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
          <FormError message={error} />
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" loading={pending}>Record refund</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AdjustDialog({ inv, kind, onClose }: { inv: Inv; kind: "DISCOUNT" | "PROCEDURE"; onClose: () => void }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ description: kind === "DISCOUNT" ? "Discount" : "", amount: "", reason: "" });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={kind === "DISCOUNT" ? "Apply discount" : "Add charge"} description={kind === "DISCOUNT" ? "Discounts reduce the balance and are recorded in the audit log." : "Procedures, dressings, injections and other services."}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => adjustmentAction(inv.id, { kind, ...f }), { onSuccess: onClose }); }}>
          <Field label="Description" htmlFor="ad-d"><Input id="ad-d" required value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} list={kind === "PROCEDURE" ? "proc-list" : undefined} /></Field>
          <datalist id="proc-list">{["Dressing", "Injection administration", "Nebulisation", "ECG", "Suturing"].map((x) => <option key={x} value={x} />)}</datalist>
          <Field label="Amount (₹)" htmlFor="ad-a"><Input id="ad-a" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label={kind === "DISCOUNT" ? "Reason / approval" : "Note (optional)"} htmlFor="ad-r"><Input id="ad-r" required={kind === "DISCOUNT"} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
          <FormError message={error} />
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>{kind === "DISCOUNT" ? "Apply discount" : "Add charge"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
