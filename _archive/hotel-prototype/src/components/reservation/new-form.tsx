"use client";

import * as React from "react";
import { Search, UserPlus, X, CheckCircle2, AlertTriangle, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import { createReservationAction, quoteAction, searchGuestsAction } from "@/app/actions";
import { addDays, diffDays, fmtDate, type ISODate } from "@/lib/dates";
import { formatMoney, parseRupees, bpsToPercent } from "@/lib/money";
import { cn } from "@/lib/utils";
import { RoomPicker } from "./dialogs";

export type TypeOption = { id: string; name: string; code: string; baseRate: number; capacity: number };
type GuestHit = { id: string; firstName: string; lastName: string; phone: string; email: string | null; vip: boolean };
type QuoteData = Extract<Awaited<ReturnType<typeof quoteAction>>, { ok: true }>["data"];

export function NewReservationForm({
  types,
  roomTypeOfRoom,
  initial,
  today,
  walkIn = false,
  onCreated,
  onCancel,
  compact,
}: {
  types: TypeOption[];
  roomTypeOfRoom: (roomId: string) => string | undefined;
  initial: { roomId: string | null; checkIn: ISODate; checkOut?: ISODate; roomTypeId?: string };
  today: ISODate;
  walkIn?: boolean;
  onCreated: (r: { id: string; code: string }) => void;
  onCancel?: () => void;
  compact?: boolean;
}) {
  const { exec, pending, error } = useAction();
  const initialType = (initial.roomId && roomTypeOfRoom(initial.roomId)) || initial.roomTypeId || types[0]?.id || "";
  const [f, setF] = React.useState({
    checkIn: walkIn ? today : initial.checkIn,
    checkOut: initial.checkOut ?? addDays(walkIn ? today : initial.checkIn, 1),
    adults: 2,
    children: 0,
    roomTypeId: initialType,
    roomId: initial.roomId as string | null,
    rate: ((types.find((t) => t.id === initialType)?.baseRate ?? 0) / 100).toString(),
    rateTouched: false,
    source: "Direct",
    arrivalTime: "",
    notes: "",
    status: "CONFIRMED" as "CONFIRMED" | "TENTATIVE",
  });
  const [guest, setGuest] = React.useState<GuestHit | null>(null);
  const [newGuest, setNewGuest] = React.useState<null | { firstName: string; lastName: string; phone: string; email: string; idType: string; idNumber: string }>(null);
  const [q, setQ] = React.useState("");
  const [hits, setHits] = React.useState<GuestHit[] | null>(null);
  const [searching, setSearching] = React.useState(false);
  const [quote, setQuote] = React.useState<{ data?: QuoteData; error?: string; loading: boolean }>({ loading: false });

  // Guest search (debounced)
  React.useEffect(() => {
    if (q.trim().length < 2) {
      setHits(null);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      const res = await searchGuestsAction(q);
      setHits(res.ok ? res.data : []);
      setSearching(false);
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  // Live availability + price quote
  const ratePaise = parseRupees(f.rate);
  React.useEffect(() => {
    if (!f.roomTypeId || f.checkOut <= f.checkIn) {
      setQuote({ loading: false, error: f.checkOut <= f.checkIn ? "Departure must be after arrival." : undefined });
      return;
    }
    setQuote((qq) => ({ ...qq, loading: true }));
    const t = setTimeout(async () => {
      const res = await quoteAction({ roomTypeId: f.roomTypeId, checkIn: f.checkIn, checkOut: f.checkOut, ratePaise: ratePaise ?? undefined });
      setQuote(res.ok ? { data: res.data, loading: false } : { error: res.error, loading: false });
    }, 200);
    return () => clearTimeout(t);
  }, [f.roomTypeId, f.checkIn, f.checkOut, ratePaise]);

  const type = types.find((t) => t.id === f.roomTypeId);
  const overCapacity = type ? f.adults + f.children > type.capacity : false;
  const soldOut = quote.data ? quote.data.availability.minAvailable < 1 : false;
  const guestReady = !!guest || (!!newGuest && newGuest.firstName.trim() && newGuest.phone.trim());
  const canSubmit = guestReady && !!quote.data && !soldOut && !overCapacity && ratePaise !== null && (!walkIn || !!f.roomId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    exec(
      () =>
        createReservationAction({
          guestId: guest?.id,
          guest: guest ? undefined : newGuest ? { ...newGuest, idType: newGuest.idNumber ? newGuest.idType : undefined, idNumber: newGuest.idNumber || undefined } : undefined,
          roomTypeId: f.roomTypeId,
          roomId: f.roomId,
          checkIn: f.checkIn,
          checkOut: f.checkOut,
          adults: f.adults,
          children: f.children,
          ratePaise: ratePaise ?? undefined,
          source: f.source,
          arrivalTime: f.arrivalTime || undefined,
          notes: f.notes,
          status: f.status,
          walkIn,
        }),
      { onSuccess: (d) => onCreated(d), successMessage: walkIn ? "Walk-in checked in" : undefined },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {/* Guest */}
      <section aria-labelledby="nf-guest">
        <h3 id="nf-guest" className="mb-2 text-sm font-semibold text-ink-800">Guest</h3>
        {guest ? (
          <div className="flex items-center gap-3 rounded-md border border-brass-300 bg-brass-50 px-3 py-2">
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{guest.vip && <Crown className="mr-1 inline size-3.5 text-brass-500" aria-label="VIP" />}{guest.firstName} {guest.lastName}</div>
              <div className="tnum text-xs text-ink-500">{guest.phone}{guest.email ? ` · ${guest.email}` : ""}</div>
            </div>
            <Button type="button" size="icon" variant="ghost" aria-label="Change guest" onClick={() => setGuest(null)}><X /></Button>
          </div>
        ) : newGuest ? (
          <div className="grid grid-cols-2 gap-2.5 rounded-md border border-line p-3">
            <Field label="First name" htmlFor="ng-f"><Input id="ng-f" required autoFocus value={newGuest.firstName} onChange={(e) => setNewGuest({ ...newGuest, firstName: e.target.value })} /></Field>
            <Field label="Last name" htmlFor="ng-l"><Input id="ng-l" value={newGuest.lastName} onChange={(e) => setNewGuest({ ...newGuest, lastName: e.target.value })} /></Field>
            <Field label="Phone" htmlFor="ng-p"><Input id="ng-p" type="tel" required value={newGuest.phone} onChange={(e) => setNewGuest({ ...newGuest, phone: e.target.value })} placeholder="+91 98xxx xxxxx" /></Field>
            <Field label="Email" htmlFor="ng-e"><Input id="ng-e" type="email" value={newGuest.email} onChange={(e) => setNewGuest({ ...newGuest, email: e.target.value })} /></Field>
            {walkIn && (
              <>
                <Field label="ID type" htmlFor="ng-it">
                  <Select id="ng-it" value={newGuest.idType} onChange={(e) => setNewGuest({ ...newGuest, idType: e.target.value })}>
                    {["Aadhaar", "Passport", "Driving licence", "Voter ID", "PAN"].map((x) => <option key={x}>{x}</option>)}
                  </Select>
                </Field>
                <Field label="ID number" htmlFor="ng-in"><Input id="ng-in" required value={newGuest.idNumber} onChange={(e) => setNewGuest({ ...newGuest, idNumber: e.target.value })} /></Field>
              </>
            )}
            <div className="col-span-2 flex justify-end">
              <Button type="button" size="sm" variant="ghost" onClick={() => setNewGuest(null)}>Search existing guests instead</Button>
            </div>
          </div>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
            <Input aria-label="Search guests by name, phone or reservation ID" placeholder="Search name, phone or reservation ID" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={!compact} />
            {q.trim().length >= 2 && (
              <ul className="mt-1 max-h-56 overflow-y-auto rounded-md border border-line bg-ivory-50 text-sm shadow-sm" aria-live="polite">
                {searching && !hits && <li className="px-3 py-2 text-ink-500">Searching…</li>}
                {hits?.map((h) => (
                  <li key={h.id}>
                    <button type="button" onClick={() => setGuest(h)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-ivory-200 focus-visible:bg-ivory-200">
                      <span className="truncate font-medium">{h.vip && <Crown className="mr-1 inline size-3 text-brass-500" aria-label="VIP" />}{h.firstName} {h.lastName}</span>
                      <span className="tnum shrink-0 text-xs text-ink-500">{h.phone}</span>
                    </button>
                  </li>
                ))}
                {hits && hits.length === 0 && <li className="px-3 py-2 text-ink-500">No guests match “{q}”.</li>}
              </ul>
            )}
            <Button
              type="button"
              size="sm"
              className="mt-2"
              onClick={() => {
                const parts = q.trim().split(/\s+/);
                const looksPhone = /^[+\d][\d\s-]{5,}$/.test(q.trim());
                setNewGuest({ firstName: looksPhone ? "" : parts[0] ?? "", lastName: looksPhone ? "" : parts.slice(1).join(" "), phone: looksPhone ? q.trim() : "", email: "", idType: "Aadhaar", idNumber: "" });
              }}
            >
              <UserPlus /> New guest
            </Button>
          </div>
        )}
      </section>

      {/* Stay */}
      <section aria-labelledby="nf-stay" className="flex flex-col gap-3">
        <h3 id="nf-stay" className="text-sm font-semibold text-ink-800">Stay</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Arrival" htmlFor="nf-in">
            <Input id="nf-in" type="date" min={today} disabled={walkIn} value={f.checkIn} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, checkIn: v, checkOut: x.checkOut <= v ? addDays(v, 1) : x.checkOut })); }} />
          </Field>
          <Field label="Departure" htmlFor="nf-out" hint={f.checkOut > f.checkIn ? `${diffDays(f.checkIn, f.checkOut)} night${diffDays(f.checkIn, f.checkOut) === 1 ? "" : "s"}` : undefined}>
            <Input id="nf-out" type="date" min={addDays(f.checkIn, 1)} value={f.checkOut} onChange={(e) => setF({ ...f, checkOut: e.target.value })} />
          </Field>
          <Field label="Adults" htmlFor="nf-ad"><Input id="nf-ad" type="number" min={1} max={10} value={f.adults} onChange={(e) => setF({ ...f, adults: Number(e.target.value) || 1 })} /></Field>
          <Field label="Children" htmlFor="nf-ch"><Input id="nf-ch" type="number" min={0} max={10} value={f.children} onChange={(e) => setF({ ...f, children: Number(e.target.value) || 0 })} /></Field>
          <Field label="Room type" htmlFor="nf-type" className="col-span-2" error={overCapacity ? `${type?.name} sleeps ${type?.capacity}.` : null}>
            <Select
              id="nf-type"
              value={f.roomTypeId}
              onChange={(e) => {
                const t = types.find((x) => x.id === e.target.value);
                setF({ ...f, roomTypeId: e.target.value, roomId: f.roomId && roomTypeOfRoom(f.roomId) === e.target.value ? f.roomId : null, rate: f.rateTouched ? f.rate : ((t?.baseRate ?? 0) / 100).toString() });
              }}
            >
              {types.map((t) => <option key={t.id} value={t.id}>{t.name} · sleeps {t.capacity} · {formatMoney(t.baseRate)}</option>)}
            </Select>
          </Field>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[12px] font-medium uppercase tracking-[0.06em] text-ink-500">Room {walkIn ? "(required, must be clean)" : "(optional)"}</span>
            {f.roomId && !walkIn && <Button type="button" size="sm" variant="ghost" onClick={() => setF({ ...f, roomId: null })}>Assign later</Button>}
          </div>
          {f.checkOut > f.checkIn && (
            <RoomPicker
              checkIn={f.checkIn}
              checkOut={f.checkOut}
              value={f.roomId}
              requireClean={walkIn}
              preferTypeId={f.roomTypeId}
              onChange={(id, room) => {
                const t = room ? types.find((x) => x.id === room.roomTypeId) : undefined;
                setF({ ...f, roomId: id, roomTypeId: room?.roomTypeId ?? f.roomTypeId, rate: f.rateTouched || !t ? f.rate : (t.baseRate / 100).toString() });
              }}
            />
          )}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Nightly rate (₹)" htmlFor="nf-rate" error={ratePaise === null ? "Enter a rate like 4500" : null}>
            <Input id="nf-rate" inputMode="decimal" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value, rateTouched: true })} />
          </Field>
          {!walkIn && (
            <Field label="Source" htmlFor="nf-src">
              <Select id="nf-src" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
                {["Direct", "Phone", "Website", "Booking.com", "MakeMyTrip", "Agoda", "Corporate", "Travel agent"].map((s) => <option key={s}>{s}</option>)}
              </Select>
            </Field>
          )}
          {!walkIn && (
            <Field label="ETA" htmlFor="nf-eta"><Input id="nf-eta" type="time" value={f.arrivalTime} onChange={(e) => setF({ ...f, arrivalTime: e.target.value })} /></Field>
          )}
          {!walkIn && (
            <Field label="Status" htmlFor="nf-status">
              <Select id="nf-status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as "CONFIRMED" | "TENTATIVE" })}>
                <option value="CONFIRMED">Confirmed</option>
                <option value="TENTATIVE">Tentative hold</option>
              </Select>
            </Field>
          )}
        </div>
        <Field label="Notes" htmlFor="nf-notes"><Textarea id="nf-notes" className="min-h-14" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Requests, billing instructions…" /></Field>
      </section>

      {/* Quote */}
      <section aria-labelledby="nf-quote" aria-live="polite" className={cn("rounded-md border bg-ivory-100 p-3 transition-opacity", quote.loading && "opacity-60", soldOut ? "border-cancelled/40" : "border-line")}>
        <h3 id="nf-quote" className="mb-2 flex items-center justify-between text-sm font-semibold text-ink-800">
          Availability & price
          {quote.data && (soldOut ? (
            <span className="flex items-center gap-1 text-xs font-medium text-cancelled"><AlertTriangle className="size-3.5" aria-hidden /> Sold out on some nights</span>
          ) : (
            <span className="flex items-center gap-1 text-xs font-medium text-clean"><CheckCircle2 className="size-3.5" aria-hidden /> {quote.data.availability.minAvailable} of {quote.data.availability.total} {quote.data.roomType.name} free</span>
          ))}
        </h3>
        {quote.error && <p className="text-sm text-cancelled">{quote.error}</p>}
        {quote.data && (
          <table className="w-full text-sm">
            <tbody className="tnum">
              <tr><td className="py-0.5 text-ink-700">{quote.data.nightCount} night{quote.data.nightCount === 1 ? "" : "s"} × {formatMoney(quote.data.rate)}</td><td className="text-right">{formatMoney(quote.data.subtotal)}</td></tr>
              <tr><td className="py-0.5 text-ink-700">GST on room @ {bpsToPercent(quote.data.taxBps)}</td><td className="text-right">{formatMoney(quote.data.tax)}</td></tr>
              <tr className="border-t border-line-strong font-semibold"><td className="pt-1.5">Total</td><td className="pt-1.5 text-right text-base">{formatMoney(quote.data.total)}</td></tr>
            </tbody>
          </table>
        )}
        {quote.data && quote.data.availability.perNight.some((n) => n.available < 1) && (
          <p className="mt-1 text-xs text-cancelled">Full on {quote.data.availability.perNight.filter((n) => n.available < 1).map((n) => fmtDate(n.date)).join(", ")}.</p>
        )}
      </section>

      <FormError message={error} />
      <div className="flex justify-end gap-2">
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Discard</Button>}
        <Button type="submit" variant="primary" size="lg" loading={pending} disabled={!canSubmit}>
          {walkIn ? "Check in walk-in" : f.status === "TENTATIVE" ? "Place hold" : "Confirm booking"}
        </Button>
      </div>
      {!guestReady && <p className="-mt-3 text-right text-xs text-ink-500">Choose or add a guest to continue.</p>}
    </form>
  );
}
