"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, PackagePlus, Pill } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import { dispenseAction, receiveStockAction } from "@/app/actions";
import { formatMoney } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Item = { id: string; drug: string; dose: string; frequency: string; durationDays: number; quantity: number; instructions: string; stock: number; unitPrice: number };
type Q = { id: string; authorizedAt: string | null; patient: string; mrn: string; allergies: string[]; doctor: string; items: Item[] };
type Drug = { id: string; label: string; unitPrice: number; batches: { id: string; batchNo: string; expiry: string; quantity: number }[] };

export function PharmacyDesk({ tab, queue, recent, drugs, today, soon, timezone, canDispense, canStock }: { tab: "queue" | "stock"; queue: Q[]; recent: { id: string; at: string; patient: string; lines: string[] }[]; drugs: Drug[]; today: string; soon: string; timezone: string; canDispense: boolean; canStock: boolean }) {
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="px-4 py-5 md:px-8">
      <nav className="mb-5 flex gap-1.5" aria-label="Pharmacy views">
        <Link href="/pharmacy" aria-current={tab === "queue" ? "page" : undefined} className={cn("flex h-10 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold", tab === "queue" ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-paper-50 hover:bg-paper-200")}>To dispense <span className={cn("token-face tnum rounded-md px-1.5 text-[15px]", tab === "queue" ? "bg-white/15" : "bg-paper-200")}>{queue.length}</span></Link>
        <Link href="/pharmacy?tab=stock" aria-current={tab === "stock" ? "page" : undefined} className={cn("flex h-10 items-center rounded-lg border px-3.5 text-sm font-semibold", tab === "stock" ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-paper-50 hover:bg-paper-200")}>Stock and batches</Link>
      </nav>
      {tab === "queue" ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-label="Prescriptions awaiting dispense">
            {queue.length === 0 ? <p className="rounded-lg border border-dashed border-line-strong px-6 py-10 text-center text-ink-500">No authorised prescriptions waiting.</p> : (
              <ul className="space-y-3">{queue.map((q) => <RxCard key={q.id} q={q} fmt={fmt} canDispense={canDispense} />)}</ul>
            )}
          </section>
          <aside aria-labelledby="recent-h">
            <h2 id="recent-h" className="mb-2.5 text-[15px] font-bold">Recently dispensed</h2>
            <ul className="space-y-2 text-sm">
              {recent.map((r) => (
                <li key={r.id} className="rounded-md border border-line bg-paper-50 px-3 py-2"><div className="flex justify-between gap-2"><b className="truncate font-medium">{r.patient}</b><span className="tnum shrink-0 text-xs text-ink-500">{fmt.format(new Date(r.at))}</span></div><ul className="text-xs text-ink-500">{r.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></li>
              ))}
              {recent.length === 0 && <li className="text-ink-500">Nothing yet.</li>}
            </ul>
          </aside>
        </div>
      ) : (
        <StockView drugs={drugs} today={today} soon={soon} canStock={canStock} />
      )}
    </div>
  );
}

function RxCard({ q, fmt, canDispense }: { q: Q; fmt: Intl.DateTimeFormat; canDispense: boolean }) {
  const { exec, pending, error } = useAction();
  const [requestKey] = React.useState(() => crypto.randomUUID());
  const short = q.items.filter((i) => i.stock < i.quantity);
  const total = q.items.reduce((a, i) => a + i.quantity * i.unitPrice, 0);
  return (
    <li className="overflow-hidden rounded-xl border border-line bg-paper-50">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 pb-2.5 pt-3.5">
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold">{q.patient} <span className="token-face tnum text-sm font-normal text-ink-500">{q.mrn}</span></p>
          <p className="text-sm text-ink-500">Authorised by {q.doctor}{q.authorizedAt ? <>, <span className="tnum">{fmt.format(new Date(q.authorizedAt))}</span></> : null}</p>
        </div>
        <span className="tnum text-sm text-ink-500">{q.items.length === 1 ? "1 item" : `${q.items.length} items`}</span>
      </div>
      {q.allergies.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 bg-alert px-4 py-1.5 text-sm text-white"><AlertTriangle className="size-4" aria-hidden /><b>Allergies</b>{q.allergies.map((a) => <span key={a} className="rounded bg-white/15 px-1.5 font-semibold">{a}</span>)}</p>
      )}
      <ul className="divide-y divide-line border-y border-line">
        {q.items.map((i) => {
          const isShort = i.stock < i.quantity;
          return (
            <li key={i.id} className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5", isShort && "bg-alert-bg")}>
              <span className="token-face tnum grid h-10 min-w-12 place-items-center rounded-lg bg-navy-900 px-1.5 text-lg text-white" aria-label={`Quantity ${i.quantity}`}>{i.quantity}</span>
              <span className="min-w-0"><b className="block truncate font-semibold">{i.drug}</b><span className="block text-sm text-ink-500">{i.dose}, {i.frequency}, {i.durationDays} days{i.instructions ? `. ${i.instructions}` : ""}</span></span>
              <span className={cn("tnum text-right text-sm", isShort ? "font-bold text-alert" : "text-ink-500")}>{isShort ? `Short by ${i.quantity - i.stock}` : `${i.stock} in stock`}</span>
            </li>
          );
        })}
      </ul>
      {short.length > 0 && <p className="px-4 pt-2.5 text-sm font-medium text-alert">Not enough in-date stock for {short.map((s) => s.drug).join(", ")}. Receive stock or contact the prescriber.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <span className="tnum text-sm text-ink-500">Adds <b className="token-face text-ink-900">{formatMoney(total)}</b> + GST to the patient&apos;s invoice</span>
        {!canDispense && <span className="rounded-md bg-paper-200 px-2 py-1 text-xs text-ink-700">Next: dispensing by a pharmacist</span>}
        {canDispense && <Button variant="primary" size="lg" loading={pending} disabled={short.length > 0} onClick={() => exec(() => dispenseAction(q.id, requestKey))} title={short.length ? "Not enough in-date stock" : undefined}><Pill /> Dispense all</Button>}
      </div>
      <div className="px-4 pb-2"><FormError message={error} /></div>
    </li>
  );
}

function StockView({ drugs, today, soon, canStock }: { drugs: Drug[]; today: string; soon: string; canStock: boolean }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ drugId: "", batchNo: "", expiry: "", quantity: "" });
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="overflow-x-auto rounded-lg border border-line bg-paper-50">
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="border-b border-line text-left text-xs text-ink-500"><th className="px-4 py-2 font-medium">Medicine</th><th className="font-medium">In-date stock</th><th className="font-medium">Batches (first to expire first)</th><th className="px-4 text-right font-medium">Unit price</th></tr></thead>
          <tbody>
            {drugs.map((d) => {
              const good = d.batches.filter((b) => b.expiry > today && b.quantity > 0);
              const qty = good.reduce((a, b) => a + b.quantity, 0);
              return (
                <tr key={d.id} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-2 font-medium">{d.label}</td>
                  <td className={cn("tnum py-2", qty < 50 && "font-semibold text-alert")}>{qty}{qty < 50 && <span className="ml-1 text-xs">low</span>}</td>
                  <td className="py-2">
                    <ul className="flex flex-wrap gap-1">
                      {d.batches.filter((b) => b.quantity > 0).map((b) => {
                        const expired = b.expiry <= today;
                        const expiring = !expired && b.expiry <= soon;
                        return <li key={b.id} className={cn("tnum rounded border px-1.5 py-0.5 text-xs", expired ? "border-alert/40 bg-alert-bg text-alert line-through" : expiring ? "border-warn/40 bg-warn-bg text-warn" : "border-line")} title={expired ? "Expired — not dispensable" : expiring ? "Expiring within 60 days" : undefined}>{b.batchNo} · {b.quantity} · exp {fmtDate(b.expiry)}</li>;
                      })}
                    </ul>
                  </td>
                  <td className="tnum px-4 py-2 text-right">{formatMoney(d.unitPrice)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {canStock && (
        <form className="self-start rounded-lg border border-line bg-paper-50 p-4" onSubmit={(e) => { e.preventDefault(); exec(() => receiveStockAction(f), { onSuccess: () => setF({ drugId: "", batchNo: "", expiry: "", quantity: "" }) }); }}>
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><PackagePlus className="size-4" aria-hidden />Receive stock</h2>
          <div className="space-y-2">
            <Field label="Medicine" htmlFor="st-d"><Select id="st-d" required value={f.drugId} onChange={(e) => setF({ ...f, drugId: e.target.value })}><option value="">Choose…</option>{drugs.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</Select></Field>
            <Field label="Batch no." htmlFor="st-b"><Input id="st-b" required value={f.batchNo} onChange={(e) => setF({ ...f, batchNo: e.target.value })} /></Field>
            <Field label="Expiry" htmlFor="st-e"><Input id="st-e" type="date" min={today} required value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} /></Field>
            <Field label="Quantity (units)" htmlFor="st-q"><Input id="st-q" inputMode="numeric" required value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
          </div>
          <FormError message={error} />
          <Button type="submit" variant="primary" className="mt-3 w-full" loading={pending}><CheckCircle2 /> Add to stock</Button>
        </form>
      )}
    </div>
  );
}
