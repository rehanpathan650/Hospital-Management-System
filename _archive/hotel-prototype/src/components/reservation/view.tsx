"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, BedDouble, ChevronDown, Crown, IdCard, Mail, Phone, Printer, Users, Ban } from "lucide-react";
import type { ReservationDetail } from "@/lib/queries";
import { ResStatus, RoomState } from "@/components/status";
import { Button } from "@/components/ui/button";
import { diffDays, fmtDate } from "@/lib/dates";
import { bpsToPercent, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ReservationActions } from "./actions-bar";
import { StayProgress } from "./progress";
import { VoidDialog } from "./dialogs";

const METHOD: Record<string, string> = { CASH: "Cash", UPI: "UPI", BANK_TRANSFER: "Bank transfer", CARD_TERMINAL: "Card terminal" };

export function ReservationView({ r, isManager, initialAction }: { r: ReservationDetail; isManager: boolean; initialAction: string | null }) {
  const nights = diffDays(r.checkIn, r.checkOut);
  return (
    <div className="flex flex-col">
      {/* Sticky header: who, when, where, state */}
      <header className="sticky top-0 z-20 border-b border-line bg-ivory-100/95 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 md:px-6">
          <Button size="icon" variant="ghost" asChild><Link href={`/board?r=${r.id}`} aria-label="Back to board"><ArrowLeft /></Link></Button>
          <div className="min-w-0 flex-1">
            <div className="tnum text-[11px] font-medium uppercase tracking-[0.08em] text-ink-500">Reservation #{r.code}{r.isWalkIn ? " · Walk-in" : ""}</div>
            <h1 className="break-words font-serif text-[24px] leading-tight">
              {r.guest.vip && <Crown className="mr-1.5 inline size-5 -translate-y-0.5 text-brass-500" aria-label="VIP" />}
              {r.guest.name}
            </h1>
          </div>
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <div><dt className="sr-only">Stay</dt><dd className="tnum">{fmtDate(r.checkIn, "long")} → {fmtDate(r.checkOut, "long")} <span className="text-ink-500">· {nights}n</span></dd></div>
            <div><dt className="sr-only">Room</dt><dd className="flex items-center gap-1.5"><BedDouble className="size-4 text-ink-400" aria-hidden />{r.room ? <span className="tnum font-semibold">{r.room.number}</span> : <span className="text-tentative">Unassigned</span>}<span className="text-ink-500">{r.roomType.name}</span></dd></div>
            <div><dt className="sr-only">Status</dt><dd><ResStatus status={r.status} /></dd></div>
            {r.billing && (
              <div><dt className="sr-only">Balance</dt><dd className={cn("tnum font-semibold", r.billing.summary.projectedBalance > 0 ? "text-dirty" : "text-clean")}>{formatMoney(r.billing.summary.projectedBalance)} {r.billing.summary.projectedBalance > 0 ? "due" : ""}</dd></div>
            )}
          </dl>
        </div>
        <StayProgress status={r.status} className="mx-4 mb-3 max-w-xl md:mx-6" />
      </header>

      <div className="grid gap-5 px-4 py-5 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Next action" className="rounded-lg border border-line bg-ivory-50 p-4">
            <AutoActions r={r} isManager={isManager} initialAction={initialAction} />
          </section>
          {r.billing ? <Folio r={r} isManager={isManager} /> : (
            <section className="rounded-lg border border-line bg-ivory-50 p-6 text-sm text-ink-500"><Ban className="mr-1 inline size-4" aria-hidden />Billing is restricted for your role.</section>
          )}
        </div>

        <aside className="flex flex-col gap-5">
          <section aria-labelledby="g-h" className="rounded-lg border border-line bg-ivory-50 p-4">
            <h2 id="g-h" className="mb-3 font-serif text-lg">Guest</h2>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center gap-2"><Phone className="size-4 text-ink-400" aria-hidden /><a href={`tel:${r.guest.phone}`} className="tnum hover:underline">{r.guest.phone}</a></li>
              {r.guest.email && <li className="flex items-center gap-2"><Mail className="size-4 text-ink-400" aria-hidden /><a href={`mailto:${r.guest.email}`} className="break-all hover:underline">{r.guest.email}</a></li>}
              <li className="flex items-center gap-2"><IdCard className="size-4 text-ink-400" aria-hidden />{r.guest.idNumber ? `${r.guest.idType} · ${r.guest.idNumber}` : <span className="text-ink-500">ID collected at check-in</span>}</li>
              <li className="flex items-center gap-2"><Users className="size-4 text-ink-400" aria-hidden />{r.adults} adult{r.adults === 1 ? "" : "s"}{r.children ? ` + ${r.children} child${r.children === 1 ? "" : "ren"}` : ""}</li>
            </ul>
            {r.guest.notes && <p className="mt-3 rounded-md border-l-2 border-brass-300 bg-brass-50 px-3 py-2 text-sm">{r.guest.notes}</p>}
            <Link href={`/guests/${r.guest.id}`} className="mt-3 inline-block text-xs font-medium text-brass-700 hover:underline">Profile & stay history →</Link>
          </section>

          <section aria-labelledby="rm-h" className="rounded-lg border border-line bg-ivory-50 p-4">
            <h2 id="rm-h" className="mb-3 font-serif text-lg">Stay</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-ink-500">Room</dt>
              <dd className="flex items-center gap-2">{r.room ? <><span className="tnum font-semibold">{r.room.number}</span><RoomState status={r.room.blocked ? "MAINTENANCE" : r.room.housekeepingStatus} /></> : "Not assigned"}</dd>
              <dt className="text-ink-500">Type</dt><dd>{r.roomType.name}</dd>
              <dt className="text-ink-500">Rate</dt><dd className="tnum">{formatMoney(r.rate)} / night</dd>
              <dt className="text-ink-500">Source</dt><dd>{r.source}</dd>
              {r.arrivalTime && <><dt className="text-ink-500">ETA</dt><dd className="tnum">{r.arrivalTime}</dd></>}
              {r.checkedInAt && <><dt className="text-ink-500">Checked in</dt><dd className="tnum">{fmtTime(r.checkedInAt, r.settings.timezone)}</dd></>}
              {r.checkedOutAt && <><dt className="text-ink-500">Checked out</dt><dd className="tnum">{fmtTime(r.checkedOutAt, r.settings.timezone)}</dd></>}
            </dl>
            {r.notes && <p className="mt-3 text-sm text-ink-700">{r.notes}</p>}
            {r.cancelReason && <p className="mt-3 rounded-md bg-cancelled-bg px-3 py-2 text-sm text-cancelled">Reason: {r.cancelReason}</p>}
            {r.balanceOverride && <p className="mt-3 rounded-md bg-tentative-bg px-3 py-2 text-sm text-tentative">Manager override: {r.balanceOverride}</p>}
          </section>

          <section aria-labelledby="hist-h" className="rounded-lg border border-line bg-ivory-50 p-4">
            <h2 id="hist-h" className="mb-3 font-serif text-lg">Activity</h2>
            {r.history.length === 0 ? <p className="text-sm text-ink-500">No activity yet.</p> : (
              <ol className="space-y-2 text-sm">
                {r.history.map((h) => (
                  <li key={h.id} className="border-l-2 border-line pl-3">
                    <div className="font-medium capitalize text-ink-800">{h.action.replaceAll("_", " ").toLowerCase()}</div>
                    <div className="text-xs text-ink-500">{h.by} · {fmtTime(h.at, r.settings.timezone)}{h.reason ? ` — ${h.reason}` : ""}</div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function fmtTime(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Opens the dialog named by ?do= once (deep links from Today / Front desk). */
function AutoActions({ r, isManager, initialAction }: { r: ReservationDetail; isManager: boolean; initialAction: string | null }) {
  const allowed: Record<string, boolean> = {
    checkin: r.status === "CONFIRMED" && r.checkIn <= r.today,
    payment: !!r.billing && r.billing.summary.projectedBalance > 0 && r.status !== "CANCELLED" && r.status !== "NO_SHOW",
    checkout: r.status === "CHECKED_IN",
    edit: r.status === "CONFIRMED" || r.status === "TENTATIVE" || r.status === "CHECKED_IN",
  };
  const initial = initialAction && allowed[initialAction] ? (initialAction as "checkin" | "payment" | "checkout" | "edit") : null;
  React.useEffect(() => {
    if (!initialAction) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("do");
    window.history.replaceState(window.history.state, "", url.toString());
  }, [initialAction]);
  return <ReservationActions r={r} isManager={isManager} layout="page" initialOpen={initial} />;
}

function Folio({ r, isManager }: { r: ReservationDetail; isManager: boolean }) {
  const b = r.billing!;
  const [showVoid, setShowVoid] = React.useState(false);
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [voiding, setVoiding] = React.useState<{ id: string; label: string } | null>(null);
  const charges = b.charges.filter((c) => showVoid || !c.void);
  const roomNights = charges.filter((c) => c.type === "ROOM");
  const others = charges.filter((c) => c.type !== "ROOM");
  const preArrival = r.status === "CONFIRMED" || r.status === "TENTATIVE";
  const toggle = (k: string) => setExpanded((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  type Line = { key: string; date: string; desc: React.ReactNode; amount: number; tax: number; taxBps?: number; isVoid?: boolean; chargeId?: string; detail?: React.ReactNode };
  const lines: Line[] = [];
  if (roomNights.length) {
    const live = roomNights.filter((c) => !c.void);
    lines.push({
      key: "room",
      date: `${fmtDate(roomNights[0].serviceDate)}–${fmtDate(roomNights[roomNights.length - 1].serviceDate)}`,
      desc: <>Room charges · {live.length} night{live.length === 1 ? "" : "s"}</>,
      amount: live.reduce((a, c) => a + c.amount, 0),
      tax: live.reduce((a, c) => a + c.taxAmount, 0),
      detail: (
        <table className="w-full text-xs">
          <tbody>
            {roomNights.map((c) => (
              <tr key={c.id} className={cn(c.void && "text-ink-400 line-through")}>
                <td className="py-0.5 pl-6">{fmtDate(c.serviceDate, "long")}</td>
                <td className="py-0.5 text-right">{formatMoney(c.amount)}</td>
                <td className="py-0.5 text-right text-ink-500">+{formatMoney(c.taxAmount)} GST {bpsToPercent(c.taxBps)}</td>
                <td className="w-16 py-0.5 text-right">{isManager && !c.void && <button className="text-[11px] text-cancelled hover:underline" onClick={() => setVoiding({ id: c.id, label: `Night of ${c.serviceDate}` })}>Void</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ),
    });
  }
  for (const c of others) {
    lines.push({ key: c.id, chargeId: c.id, isVoid: c.void, date: fmtDate(c.serviceDate), desc: <>{c.type === "DISCOUNT" ? "Discount · " : ""}{c.description}</>, amount: c.amount, tax: c.taxAmount, taxBps: c.taxBps });
  }

  return (
    <section id="folio" aria-labelledby="folio-h" className="scroll-mt-28 rounded-lg border border-line bg-ivory-50">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="folio-h" className="font-serif text-xl">Folio</h2>
        <div className="flex items-center gap-3">
          {b.charges.some((c) => c.void) && (
            <label className="flex items-center gap-1.5 text-xs text-ink-500"><input type="checkbox" className="accent-[var(--color-brass-500)]" checked={showVoid} onChange={(e) => setShowVoid(e.target.checked)} /> Show voided</label>
          )}
          {(r.status === "CHECKED_IN" || r.status === "CHECKED_OUT") && (
            <Button size="sm" asChild><Link href={`/print/invoice/${r.id}`} target="_blank"><Printer /> Print invoice</Link></Button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.06em] text-ink-500">
              <th className="px-4 py-2 font-medium">Date</th>
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Amount</th>
              <th className="py-2 text-right font-medium">Tax</th>
              <th className="px-4 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="tnum">
            {preArrival && b.summary.projectedRoom > 0 && (
              <tr className="border-b border-line text-ink-500">
                <td className="px-4 py-2">{fmtDate(r.checkIn)}</td>
                <td className="py-2 italic">Room charges post at check-in · {diffDays(r.checkIn, r.checkOut)} nights (estimate)</td>
                <td className="py-2 text-right" colSpan={2}></td>
                <td className="px-4 py-2 text-right">{formatMoney(b.summary.projectedRoom)}</td>
              </tr>
            )}
            {lines.length === 0 && !preArrival && <tr><td colSpan={5} className="px-4 py-6 text-center text-ink-500">No charges posted yet.</td></tr>}
            {lines.map((l) => (
              <React.Fragment key={l.key}>
                <tr className={cn("border-b border-line", l.isVoid && "text-ink-400 line-through")}>
                  <td className="whitespace-nowrap px-4 py-2 align-top text-ink-500">{l.date}</td>
                  <td className="py-2 align-top">
                    {l.detail ? (
                      <button className="flex items-center gap-1 text-left hover:text-brass-700" aria-expanded={expanded.has(l.key)} onClick={() => toggle(l.key)}>
                        <ChevronDown className={cn("size-4 transition-transform", expanded.has(l.key) && "rotate-180")} aria-hidden />{l.desc}
                      </button>
                    ) : (
                      <span className="flex items-center gap-2">{l.desc}{isManager && l.chargeId && !l.isVoid && <button className="text-[11px] text-cancelled no-underline hover:underline" onClick={() => setVoiding({ id: l.chargeId!, label: String(l.key) })}>Void</button>}</span>
                    )}
                  </td>
                  <td className={cn("py-2 text-right align-top", l.amount < 0 && "text-clean")}>{formatMoney(l.amount)}</td>
                  <td className="py-2 text-right align-top text-ink-500">{formatMoney(l.tax)}</td>
                  <td className={cn("px-4 py-2 text-right align-top font-medium", l.amount < 0 && "text-clean")}>{formatMoney(l.amount + l.tax)}</td>
                </tr>
                {l.detail && expanded.has(l.key) && (
                  <tr className="animate-fade-in border-b border-line bg-ivory-100"><td colSpan={5} className="px-4 py-2">{l.detail}</td></tr>
                )}
              </React.Fragment>
            ))}
            {b.payments.map((p) => (
              <tr key={p.id} className="border-b border-line bg-ivory-100/60">
                <td className="whitespace-nowrap px-4 py-2 text-ink-500">{fmtTime(p.createdAt, r.settings.timezone).split(",")[0]}</td>
                <td className="py-2">
                  {p.kind === "PAYMENT" ? "Payment" : "Refund"} · {METHOD[p.method]}
                  {p.reference && <span className="ml-1.5 font-mono text-xs text-ink-500">{p.reference}</span>}
                  {p.note && <span className="block text-xs text-ink-500">{p.note}</span>}
                </td>
                <td colSpan={2}></td>
                <td className={cn("px-4 py-2 text-right font-medium", p.kind === "PAYMENT" ? "text-clean" : "text-dirty")}>{p.kind === "PAYMENT" ? "−" : "+"}{formatMoney(p.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="tnum">
            <tr className="text-ink-700"><td colSpan={4} className="px-4 pt-3 text-right">Charges (incl. tax)</td><td className="px-4 pt-3 text-right">{formatMoney(b.summary.totalCharges + b.summary.projectedRoom)}</td></tr>
            <tr className="text-ink-700"><td colSpan={4} className="px-4 text-right">of which GST</td><td className="px-4 text-right">{formatMoney(b.summary.tax)}</td></tr>
            <tr className="text-ink-700"><td colSpan={4} className="px-4 text-right">Paid</td><td className="px-4 text-right">−{formatMoney(b.summary.paid)}</td></tr>
            {b.summary.refunded > 0 && <tr className="text-ink-700"><td colSpan={4} className="px-4 text-right">Refunded</td><td className="px-4 text-right">+{formatMoney(b.summary.refunded)}</td></tr>}
            <tr>
              <td colSpan={4} className="px-4 pb-4 pt-2 text-right font-serif text-lg">Balance due</td>
              <td className={cn("px-4 pb-4 pt-2 text-right text-xl font-semibold", b.summary.projectedBalance > 0 ? "text-dirty" : "text-clean")}>{formatMoney(b.summary.projectedBalance)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {voiding && <VoidDialog open onOpenChange={(o) => !o && setVoiding(null)} chargeId={voiding.id} label={voiding.label} />}
    </section>
  );
}
