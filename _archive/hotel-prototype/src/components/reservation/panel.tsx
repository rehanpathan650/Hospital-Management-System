"use client";

import * as React from "react";
import Link from "next/link";
import { X, Phone, Mail, IdCard, Crown, ExternalLink, BedDouble, Users, RotateCw } from "lucide-react";
import { SheetContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ResStatus, RoomState } from "@/components/status";
import { reservationPanelAction } from "@/app/actions";
import type { ReservationDetail } from "@/lib/queries";
import { diffDays, fmtDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ReservationActions } from "./actions-bar";
import { StayProgress } from "./progress";

export function ReservationPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const [state, setState] = React.useState<{ r: ReservationDetail; isManager: boolean } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await reservationPanelAction(id);
      if (res.ok) setState({ r: res.data.detail, isManager: res.data.isManager });
      else setError(res.error);
    } catch {
      setError("Couldn't load this reservation. Check the connection.");
    }
    setLoading(false);
  }, [id]);

  React.useEffect(() => {
    load();
  }, [load]);

  const r = state?.r;
  const titleId = "panel-title";
  return (
    <SheetContent title={r ? `${r.guest.name} reservation` : "Reservation"} labelledBy={titleId}>
      {/* Sticky header */}
      <div className="border-b border-line bg-ivory-50 px-5 pb-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-500">
              <span className="tnum">#{r?.code ?? "······"}</span>
              {r?.isWalkIn && <span className="text-brass-700">Walk-in</span>}
            </div>
            <h2 id={titleId} className="mt-0.5 break-words font-serif text-[22px] leading-tight text-ink-900">
              {r ? (
                <>
                  {r.guest.vip && <Crown className="mr-1 inline size-4 -translate-y-0.5 text-brass-500" aria-label="VIP" />}
                  {r.guest.name}
                </>
              ) : (
                <span className="inline-block h-6 w-48 animate-pulse rounded bg-ivory-200" />
              )}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {r && (
              <Button size="icon" variant="ghost" asChild>
                <Link href={`/reservations/${r.id}`} aria-label="Open full reservation page" title="Open full page"><ExternalLink /></Link>
              </Button>
            )}
            <Button size="icon" variant="ghost" onClick={onClose} aria-label="Close panel (Esc)"><X /></Button>
          </div>
        </div>
        {r && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <ResStatus status={r.status} />
            <span className="tnum text-ink-700">
              {fmtDate(r.checkIn)} → {fmtDate(r.checkOut)} <span className="text-ink-500">· {diffDays(r.checkIn, r.checkOut)} night{diffDays(r.checkIn, r.checkOut) === 1 ? "" : "s"}</span>
            </span>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scrollbar-thin" aria-busy={loading}>
        {error && (
          <div role="alert" className="flex flex-col items-start gap-2 rounded-md border border-cancelled/30 bg-cancelled-bg p-3 text-sm text-cancelled">
            {error}
            <Button size="sm" onClick={load}><RotateCw /> Try again</Button>
          </div>
        )}
        {!r && !error && (
          <div className="space-y-3" aria-label="Loading">
            {[80, 120, 60].map((h) => <div key={h} className="animate-pulse rounded-md bg-ivory-200" style={{ height: h }} />)}
          </div>
        )}
        {r && (
          <div className={cn("flex flex-col gap-5 transition-opacity", loading && "opacity-60")}>
            <StayProgress status={r.status} />

            <ReservationActions r={r} isManager={state!.isManager} onChanged={load} />

            <section aria-labelledby="p-room" className="rounded-md border border-line">
              <h3 id="p-room" className="sr-only">Room</h3>
              <div className="flex items-center gap-3 px-3 py-2.5">
                <BedDouble className="size-4 text-ink-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{r.room ? <>Room <span className="tnum">{r.room.number}</span></> : <span className="text-tentative">No room assigned</span>}</div>
                  <div className="text-xs text-ink-500">{r.roomType.name} · {formatMoney(r.rate)}/night</div>
                </div>
                {r.room && <RoomState status={r.room.blocked ? "MAINTENANCE" : r.room.housekeepingStatus} />}
              </div>
              <div className="flex items-center gap-3 border-t border-line px-3 py-2 text-sm text-ink-700">
                <Users className="size-4 text-ink-400" aria-hidden />
                {r.adults} adult{r.adults === 1 ? "" : "s"}{r.children ? `, ${r.children} child${r.children === 1 ? "" : "ren"}` : ""} · {r.source}
                {r.arrivalTime && <span className="ml-auto text-xs text-ink-500">ETA {r.arrivalTime}</span>}
              </div>
            </section>

            {r.billing && (
              <section aria-labelledby="p-bal" className="rounded-md border border-line bg-ivory-100">
                <h3 id="p-bal" className="sr-only">Balance</h3>
                <dl className="grid grid-cols-3 divide-x divide-line text-center">
                  <div className="px-2 py-2.5">
                    <dt className="text-[11px] uppercase tracking-wide text-ink-500">{r.status === "CONFIRMED" || r.status === "TENTATIVE" ? "Est. total" : "Charges"}</dt>
                    <dd className="tnum mt-0.5 text-sm font-semibold">{formatMoney(r.billing.summary.totalCharges + r.billing.summary.projectedRoom)}</dd>
                  </div>
                  <div className="px-2 py-2.5">
                    <dt className="text-[11px] uppercase tracking-wide text-ink-500">Paid</dt>
                    <dd className="tnum mt-0.5 text-sm font-semibold">{formatMoney(r.billing.summary.paid - r.billing.summary.refunded)}</dd>
                  </div>
                  <div className="px-2 py-2.5">
                    <dt className="text-[11px] uppercase tracking-wide text-ink-500">Balance</dt>
                    <dd className={cn("tnum mt-0.5 text-sm font-semibold", r.billing.summary.projectedBalance > 0 ? "text-dirty" : "text-clean")}>{formatMoney(r.billing.summary.projectedBalance)}</dd>
                  </div>
                </dl>
                <Link href={`/reservations/${r.id}#folio`} className="block border-t border-line px-3 py-2 text-center text-xs font-medium text-brass-700 hover:bg-ivory-200">View folio ledger →</Link>
              </section>
            )}

            <section aria-labelledby="p-guest">
              <h3 id="p-guest" className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">Guest</h3>
              <ul className="space-y-1.5 text-sm">
                <li className="flex items-center gap-2"><Phone className="size-4 text-ink-400" aria-hidden /><a className="tnum hover:underline" href={`tel:${r.guest.phone}`}>{r.guest.phone}</a></li>
                {r.guest.email && <li className="flex items-center gap-2"><Mail className="size-4 text-ink-400" aria-hidden /><a className="break-all hover:underline" href={`mailto:${r.guest.email}`}>{r.guest.email}</a></li>}
                <li className="flex items-center gap-2"><IdCard className="size-4 text-ink-400" aria-hidden />{r.guest.idNumber ? `${r.guest.idType} · ${r.guest.idNumber}` : <span className="text-ink-500">ID not yet recorded</span>}</li>
              </ul>
              {(r.guest.notes || r.notes) && (
                <div className="mt-2 rounded-md border-l-2 border-brass-300 bg-brass-50 px-3 py-2 text-sm text-ink-700">
                  {r.notes && <p>{r.notes}</p>}
                  {r.guest.notes && <p className="mt-1 text-xs text-ink-500">Guest note: {r.guest.notes}</p>}
                </div>
              )}
              <Link href={`/guests/${r.guest.id}`} className="mt-2 inline-block text-xs font-medium text-brass-700 hover:underline">Guest profile & stay history →</Link>
            </section>

            {r.cancelReason && <p className="rounded-md bg-cancelled-bg px-3 py-2 text-sm text-cancelled">Reason: {r.cancelReason}</p>}
            {r.balanceOverride && <p className="rounded-md bg-tentative-bg px-3 py-2 text-sm text-tentative">Manager override: {r.balanceOverride}</p>}

            {r.history.length > 0 && (
              <section aria-labelledby="p-hist">
                <h3 id="p-hist" className="mb-2 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">Activity</h3>
                <ol className="space-y-1 text-xs text-ink-500">
                  {r.history.slice(0, 6).map((h) => (
                    <li key={h.id} className="flex gap-2">
                      <span className="tnum shrink-0">{new Intl.DateTimeFormat("en-IN", { timeZone: r.settings.timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(h.at))}</span>
                      <span className="text-ink-700">{h.action.replaceAll("_", " ").toLowerCase()}</span>
                      <span className="truncate">· {h.by}{h.reason ? ` — ${h.reason}` : ""}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        )}
      </div>
    </SheetContent>
  );
}
