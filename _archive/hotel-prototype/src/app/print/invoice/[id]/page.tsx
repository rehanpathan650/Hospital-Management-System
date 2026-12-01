import { Fragment } from "react";
import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { folioFor, getSettings } from "@/lib/services";
import { bpsToPercent, formatMoney } from "@/lib/money";
import { fmtDate, hotelToday, toISO, diffDays } from "@/lib/dates";
import { guestName } from "@/lib/utils";
import { PrintButton } from "./print-button";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

const METHOD: Record<string, string> = { CASH: "Cash", UPI: "UPI", BANK_TRANSFER: "Bank transfer", CARD_TERMINAL: "Card terminal" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("billing.view");
  const { id } = await params;
  const res = await prisma.reservation.findUnique({ where: { id }, include: { guest: true, room: true, roomType: true } });
  if (!res) notFound();
  const s = await getSettings();
  const { reservation, summary } = await folioFor(id);
  const charges = reservation.charges.filter((c) => !c.void);
  const rooms = charges.filter((c) => c.type === "ROOM");
  const others = charges.filter((c) => c.type !== "ROOM");
  const taxGroups = new Map<number, { base: number; tax: number }>();
  for (const c of charges) {
    const g = taxGroups.get(c.taxBps) ?? { base: 0, tax: 0 };
    g.base += c.amount;
    g.tax += c.taxAmount;
    taxGroups.set(c.taxBps, g);
  }
  const ci = toISO(res.checkIn);
  const co = toISO(res.checkOut);
  const final = res.status === "CHECKED_OUT";

  return (
    <main className="mx-auto max-w-[800px] bg-white px-10 py-10 text-[13px] text-ink-900 print:p-0">
      <div className="no-print mb-6 flex items-center justify-between rounded-md border border-line bg-ivory-100 px-4 py-2">
        <span className="text-sm text-ink-500">{final ? "Final invoice" : "Interim bill — the stay is still open"}</span>
        <PrintButton />
      </div>
      <header className="flex items-start justify-between border-b-2 border-ink-900 pb-5">
        <div>
          <h1 className="font-serif text-3xl">{s.name}</h1>
          <p className="mt-1 max-w-xs text-ink-500">{s.address}</p>
          <p className="text-ink-500">{s.phone} · {s.email}</p>
          {s.gstin && <p className="mt-1 font-medium">GSTIN {s.gstin}</p>}
        </div>
        <div className="text-right">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brass-700">{final ? "Tax invoice" : "Proforma bill"}</div>
          <div className="tnum mt-1 text-lg font-semibold">{res.invoiceNumber ?? `DRAFT-${res.code}`}</div>
          <div className="tnum text-ink-500">Date {fmtDate(final && res.checkedOutAt ? toISO(res.checkedOutAt) : hotelToday(s.timezone), "long")}</div>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-6 py-5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">Billed to</div>
          <div className="mt-1 text-base font-medium">{guestName(res.guest)}</div>
          <div className="text-ink-700">{res.guest.phone}</div>
          {res.guest.email && <div className="text-ink-700">{res.guest.email}</div>}
          {res.guest.address && <div className="text-ink-700">{res.guest.address}</div>}
        </div>
        <div className="tnum">
          <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">Stay</div>
          <div className="mt-1">Reservation <span className="font-mono">{res.code}</span></div>
          <div>Room {res.room?.number ?? "—"} · {res.roomType.name}</div>
          <div>{fmtDate(ci, "long")} → {fmtDate(co, "long")} ({diffDays(ci, co)} nights)</div>
          <div>{res.adults} adult{res.adults === 1 ? "" : "s"}{res.children ? `, ${res.children} child` : ""}</div>
        </div>
      </section>

      <table className="tnum w-full">
        <thead>
          <tr className="border-y border-ink-900 text-left text-[11px] uppercase tracking-[0.08em]">
            <th className="py-2">Description</th>
            <th className="py-2 text-right">Qty</th>
            <th className="py-2 text-right">Rate</th>
            <th className="py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rooms.length > 0 && (
            <tr className="border-b border-line">
              <td className="py-2">Accommodation — {res.roomType.name} (SAC 996311)</td>
              <td className="py-2 text-right">{rooms.length}</td>
              <td className="py-2 text-right">{formatMoney(rooms[0].amount)}</td>
              <td className="py-2 text-right">{formatMoney(rooms.reduce((a, c) => a + c.amount, 0))}</td>
            </tr>
          )}
          {others.map((c) => (
            <tr key={c.id} className="border-b border-line">
              <td className="py-2">{c.type === "DISCOUNT" ? "Discount — " : ""}{c.description} <span className="text-ink-500">({fmtDate(toISO(c.serviceDate))})</span></td>
              <td className="py-2 text-right">1</td>
              <td className="py-2 text-right">{formatMoney(c.amount)}</td>
              <td className="py-2 text-right">{formatMoney(c.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-end">
        <table className="tnum w-80">
          <tbody>
            <tr><td className="py-1 text-ink-700">Taxable value</td><td className="py-1 text-right">{formatMoney(summary.roomCharges + summary.addons + summary.discounts)}</td></tr>
            {[...taxGroups.entries()].filter(([, g]) => g.tax !== 0).map(([bps, g]) => (
              <Fragment key={bps}>
                <tr><td className="py-0.5 text-ink-700">CGST @ {bpsToPercent(bps / 2)}</td><td className="py-0.5 text-right">{formatMoney(Math.trunc(g.tax / 2))}</td></tr>
                <tr><td className="py-0.5 text-ink-700">SGST @ {bpsToPercent(bps / 2)}</td><td className="py-0.5 text-right">{formatMoney(g.tax - Math.trunc(g.tax / 2))}</td></tr>
              </Fragment>
            ))}
            <tr className="border-t border-ink-900 font-semibold"><td className="py-1.5">Total</td><td className="py-1.5 text-right">{formatMoney(summary.totalCharges)}</td></tr>
            {reservation.payments.map((p) => (
              <tr key={p.id} className="text-ink-700">
                <td className="py-0.5">{p.kind === "PAYMENT" ? "Paid" : "Refunded"} · {METHOD[p.method]}{p.reference ? ` (${p.reference})` : ""}</td>
                <td className="py-0.5 text-right">{p.kind === "PAYMENT" ? "−" : "+"}{formatMoney(p.amount)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-ink-900 text-base font-semibold"><td className="py-2">Balance due</td><td className="py-2 text-right">{formatMoney(summary.balance)}</td></tr>
          </tbody>
        </table>
      </div>
      {res.balanceOverride && <p className="mt-4 text-ink-700">Note: balance left open with manager approval — {res.balanceOverride}</p>}
      <footer className="mt-10 border-t border-line pt-4 text-center text-xs text-ink-500">
        Thank you for staying with us. This is a computer-generated invoice. Amounts in Indian Rupees.
      </footer>
    </main>
  );
}
