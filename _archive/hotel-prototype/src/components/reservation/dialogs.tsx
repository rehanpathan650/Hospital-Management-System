"use client";

import * as React from "react";
import { Sparkles, Wrench, Brush, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { HousekeepingStatus } from "@prisma/client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import {
  addChargeAction,
  checkInAction,
  checkOutAction,
  paymentAction,
  refundAction,
  reservationStatusAction,
  roomAvailabilityAction,
  updateReservationAction,
  voidChargeAction,
} from "@/app/actions";
import type { RoomAvailability } from "@/lib/inventory";
import { formatMoney, parseRupees } from "@/lib/money";
import { addDays, fmtDate, type ISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { ReservationDetail } from "@/lib/queries";

type DProps = { open: boolean; onOpenChange: (o: boolean) => void; r: ReservationDetail; onDone?: () => void };

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash" },
  { value: "UPI", label: "UPI" },
  { value: "CARD_TERMINAL", label: "Card (terminal)" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
] as const;

const toRupees = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");

// ---------------------------------------------------------------- room picker

export function RoomPicker({
  checkIn,
  checkOut,
  value,
  onChange,
  excludeReservationId,
  requireClean,
  preferTypeId,
}: {
  checkIn: ISODate;
  checkOut: ISODate;
  value: string | null;
  onChange: (id: string | null, room?: RoomAvailability) => void;
  excludeReservationId?: string;
  requireClean?: boolean;
  preferTypeId?: string;
}) {
  const [rooms, setRooms] = React.useState<RoomAvailability[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    setRooms(null);
    setErr(null);
    if (!checkIn || !checkOut || checkOut <= checkIn) return;
    roomAvailabilityAction(checkIn, checkOut, excludeReservationId).then((res) => {
      if (!alive) return;
      if (res.ok) setRooms(res.data);
      else setErr(res.error);
    });
    return () => {
      alive = false;
    };
  }, [checkIn, checkOut, excludeReservationId]);

  if (err) return <FormError message={err} />;
  if (!rooms) return <div className="h-28 animate-pulse rounded-md bg-ivory-200" aria-label="Loading rooms" />;
  const sorted = [...rooms].sort((a, b) => {
    const score = (r: RoomAvailability) => (r.free ? 0 : 2) + (r.housekeepingStatus === "CLEAN" || r.housekeepingStatus === "INSPECTED" ? 0 : 1) + (preferTypeId && r.roomTypeId !== preferTypeId ? 0.5 : 0);
    return score(a) - score(b) || a.number.localeCompare(b.number);
  });
  const free = sorted.filter((r) => r.free);
  if (!free.length) return <p className="rounded-md border border-dashed border-line-strong p-3 text-sm text-ink-500">No rooms are free for these dates.</p>;
  return (
    <div role="radiogroup" aria-label="Available rooms" className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pr-1 scrollbar-thin sm:grid-cols-3">
      {sorted.map((r) => {
        const clean = r.housekeepingStatus === "CLEAN" || r.housekeepingStatus === "INSPECTED";
        const disabled = !r.free || (requireClean && !clean);
        const reason = r.blocked ? `Out of order: ${r.blockReason}` : !r.free ? `Booked (${r.conflictCode})` : requireClean && !clean ? (r.housekeepingStatus === "IN_PROGRESS" ? "Being cleaned" : "Dirty") : null;
        const Icon = r.blocked ? Wrench : clean ? Sparkles : Brush;
        return (
          <button
            type="button"
            role="radio"
            aria-checked={value === r.id}
            aria-disabled={disabled}
            disabled={disabled}
            key={r.id}
            onClick={() => onChange(r.id, r)}
            title={reason ?? undefined}
            className={cn(
              "flex flex-col items-start rounded-md border px-2 py-1.5 text-left transition-colors",
              value === r.id ? "border-brass-500 bg-brass-50 ring-1 ring-brass-500" : "border-line-strong bg-ivory-50 hover:border-ink-400",
              disabled && "cursor-not-allowed opacity-55 hover:border-line-strong",
              r.blocked && "hatch",
            )}
          >
            <span className="flex w-full items-center justify-between">
              <span className="tnum font-semibold">{r.number}</span>
              <Icon className={cn("size-3.5", r.blocked ? "text-maint" : clean ? "text-clean" : "text-dirty")} aria-hidden />
            </span>
            <span className="w-full truncate text-[11px] text-ink-500">{reason ?? r.roomTypeName}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- check-in

export function CheckInDialog({ open, onOpenChange, r, onDone }: DProps) {
  const { exec, pending, error } = useAction();
  const [roomId, setRoomId] = React.useState<string | null>(r.room && !r.room.blocked ? r.room.id : null);
  const [form, setForm] = React.useState({ idType: r.guest.idType ?? "Aadhaar", idNumber: r.guest.idNumber ?? "", phone: r.guest.phone, email: r.guest.email ?? "" });
  const from = r.checkIn < r.today ? r.today : r.checkIn;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide title={`Check in ${r.guest.name}`} description={`${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)} · ${r.roomType.name}`}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            exec(() => checkInAction(r.id, { roomId, ...form }), { onSuccess: () => { onOpenChange(false); onDone?.(); } });
          }}
        >
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 text-sm font-semibold text-ink-800">1 · Confirm guest details</legend>
            <Field label="ID type" htmlFor="ci-idtype">
              <Select id="ci-idtype" value={form.idType} onChange={(e) => setForm({ ...form, idType: e.target.value })}>
                {["Aadhaar", "Passport", "Driving licence", "Voter ID", "PAN"].map((x) => <option key={x}>{x}</option>)}
              </Select>
            </Field>
            <Field label="ID number" htmlFor="ci-idno">
              <Input id="ci-idno" required value={form.idNumber} onChange={(e) => setForm({ ...form, idNumber: e.target.value })} autoFocus={!r.guest.idNumber} />
            </Field>
            <Field label="Phone" htmlFor="ci-phone">
              <Input id="ci-phone" type="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email" htmlFor="ci-email">
              <Input id="ci-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
          </fieldset>
          <div>
            <p className="mb-2 text-sm font-semibold text-ink-800">2 · Assign a clean room</p>
            <RoomPicker checkIn={from} checkOut={r.checkOut} value={roomId} onChange={(id) => setRoomId(id)} excludeReservationId={r.id} requireClean preferTypeId={r.roomType.id} />
            <p className="mt-1.5 text-xs text-ink-500">Dirty, in-progress and out-of-order rooms can&apos;t be assigned at check-in.</p>
          </div>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending} disabled={!roomId}>Complete check-in</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- payment

export function PaymentDialog({ open, onOpenChange, r, onDone }: DProps) {
  const { exec, pending, error } = useAction();
  const due = r.billing ? Math.max(0, r.billing.summary.projectedBalance) : 0;
  const [form, setForm] = React.useState({ method: "UPI", amount: due ? toRupees(due) : "", reference: "", note: "" });
  React.useEffect(() => {
    if (open) setForm((f) => ({ ...f, amount: due ? toRupees(due) : "" }));
  }, [open, due]);
  const needsRef = form.method !== "CASH";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Record payment" description={`${r.guest.name} · ${formatMoney(due)} due`}>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            exec(() => paymentAction(r.id, form), { onSuccess: () => { onOpenChange(false); onDone?.(); } });
          }}
        >
          <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-1.5">
            {PAYMENT_METHODS.map((m) => (
              <button
                type="button"
                role="radio"
                aria-checked={form.method === m.value}
                key={m.value}
                onClick={() => setForm({ ...form, method: m.value })}
                className={cn("rounded-md border px-3 py-2 text-sm font-medium", form.method === m.value ? "border-ink-900 bg-ink-900 text-ivory-50" : "border-line-strong hover:border-ink-400")}
              >
                {m.label}
              </button>
            ))}
          </div>
          <Field label="Amount (₹)" htmlFor="pay-amt" hint={due ? `Full balance is ${formatMoney(due)}. Enter less for a partial payment.` : undefined}>
            <Input id="pay-amt" inputMode="decimal" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="text-lg font-semibold" />
          </Field>
          {needsRef && (
            <Field label={form.method === "UPI" ? "UPI transaction ref" : form.method === "BANK_TRANSFER" ? "Bank UTR / reference" : "Terminal slip / approval no."} htmlFor="pay-ref" hint="Reference only — never enter card numbers.">
              <Input id="pay-ref" required value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} autoComplete="off" />
            </Field>
          )}
          <Field label="Note (optional)" htmlFor="pay-note">
            <Input id="pay-note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending}>Record payment</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RefundDialog({ open, onOpenChange, r, onDone }: DProps) {
  const { exec, pending, error } = useAction();
  const max = r.billing ? r.billing.summary.paid - r.billing.summary.refunded : 0;
  const [form, setForm] = React.useState({ method: "UPI", amount: "", reference: "", reason: "" });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Refund" description={`Up to ${formatMoney(max)} can be refunded. Refunds are audited.`}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => refundAction(r.id, form), { onSuccess: () => { onOpenChange(false); onDone?.(); } }); }}>
          <Field label="Method" htmlFor="rf-m">
            <Select id="rf-m" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </Select>
          </Field>
          <Field label="Amount (₹)" htmlFor="rf-a"><Input id="rf-a" inputMode="decimal" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Reference" htmlFor="rf-r"><Input id="rf-r" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
          <Field label="Reason" htmlFor="rf-why"><Textarea id="rf-why" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={pending}>Record refund</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- charge / discount

export function ChargeDialog({ open, onOpenChange, r, onDone, kind = "ADDON" }: DProps & { kind?: "ADDON" | "DISCOUNT" }) {
  const { exec, pending, error } = useAction();
  const [form, setForm] = React.useState({ type: kind, description: "", amount: "" });
  React.useEffect(() => {
    if (open) setForm({ type: kind, description: "", amount: "" });
  }, [open, kind]);
  const presets = form.type === "ADDON" ? ["Breakfast", "Laundry", "Airport transfer", "Minibar", "Room service", "Extra bed"] : ["Loyalty discount", "Service recovery", "Corporate rate adjustment"];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={form.type === "ADDON" ? "Add a charge" : "Apply a discount"} description={`Tax is applied automatically at the configured rate.`}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => addChargeAction(r.id, form), { onSuccess: () => { onOpenChange(false); onDone?.(); } }); }}>
          <div className="flex gap-1.5" role="radiogroup" aria-label="Type">
            {(["ADDON", "DISCOUNT"] as const).map((t) => (
              <button type="button" role="radio" aria-checked={form.type === t} key={t} onClick={() => setForm({ ...form, type: t })} className={cn("flex-1 rounded-md border px-3 py-1.5 text-sm font-medium", form.type === t ? "border-ink-900 bg-ink-900 text-ivory-50" : "border-line-strong")}>
                {t === "ADDON" ? "Charge" : "Discount"}
              </button>
            ))}
          </div>
          <Field label="Description" htmlFor="ch-d">
            <Input id="ch-d" required list="charge-presets" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} autoFocus />
            <datalist id="charge-presets">{presets.map((p) => <option key={p} value={p} />)}</datalist>
          </Field>
          <Field label="Amount before tax (₹)" htmlFor="ch-a">
            <Input id="ch-a" inputMode="decimal" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending}>{form.type === "ADDON" ? "Post charge" : "Apply discount"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function VoidDialog({ open, onOpenChange, chargeId, label, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; chargeId: string; label: string; onDone?: () => void }) {
  const { exec, pending, error } = useAction();
  const [reason, setReason] = React.useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Void charge" description={label}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => voidChargeAction(chargeId, reason), { onSuccess: () => { onOpenChange(false); onDone?.(); } }); }}>
          <Field label="Reason" htmlFor="void-r"><Textarea id="void-r" required value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Keep</Button>
            <Button type="submit" variant="danger" loading={pending}>Void charge</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- checkout

export function CheckoutDialog({ open, onOpenChange, r, onDone, isManager }: DProps & { isManager: boolean }) {
  const { exec, pending, error } = useAction();
  const balance = r.billing?.summary.balance ?? 0;
  const [override, setOverride] = React.useState(false);
  const [o, setO] = React.useState({ reason: "", managerEmail: "", managerPassword: "" });
  const early = r.checkOut > r.today;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Check out ${r.guest.name}`} description={`Room ${r.room?.number ?? "—"} · ${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)}`}>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            exec(() => checkOutAction(r.id, override ? { override: o } : {}), { onSuccess: () => { onOpenChange(false); onDone?.(); } });
          }}
        >
          {early && (
            <p className="flex gap-2 rounded-md border border-tentative/30 bg-tentative-bg px-3 py-2 text-sm text-tentative">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              Early departure: nights from {fmtDate(r.today > r.checkIn ? r.today : addDays(r.checkIn, 1))} will be released and their charges voided.
            </p>
          )}
          <div className="flex items-baseline justify-between rounded-md border border-line bg-ivory-100 px-3 py-2">
            <span className="text-sm text-ink-700">Balance</span>
            <span className={cn("tnum text-xl font-semibold", balance > 0 ? "text-dirty" : "text-clean")}>{formatMoney(balance)}</span>
          </div>
          {balance === 0 ? (
            <p className="flex items-center gap-2 text-sm text-clean"><CheckCircle2 className="size-4" aria-hidden /> Folio settled. The room will be marked dirty and sent to housekeeping.</p>
          ) : (
            <div className="rounded-md border border-line p-3">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brass-500)]" checked={override} onChange={(e) => setOverride(e.target.checked)} />
                <span>Leave {balance > 0 ? "the balance outstanding" : "the credit on file"} with manager authorisation</span>
              </label>
              {override && (
                <div className="mt-3 flex flex-col gap-2">
                  <Field label="Reason" htmlFor="ov-r"><Textarea id="ov-r" required value={o.reason} onChange={(e) => setO({ ...o, reason: e.target.value })} placeholder="e.g. Corporate account — invoice to company, approved by GM" /></Field>
                  {!isManager && (
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Manager email" htmlFor="ov-e"><Input id="ov-e" type="email" autoComplete="off" required value={o.managerEmail} onChange={(e) => setO({ ...o, managerEmail: e.target.value })} /></Field>
                      <Field label="Manager password" htmlFor="ov-p"><Input id="ov-p" type="password" autoComplete="off" required value={o.managerPassword} onChange={(e) => setO({ ...o, managerPassword: e.target.value })} /></Field>
                    </div>
                  )}
                  <p className="text-xs text-ink-500">This override is recorded in the audit log with the approving manager.</p>
                </div>
              )}
            </div>
          )}
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending} disabled={balance !== 0 && !override}>Complete check-out</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- edit / move / extend

export function EditStayDialog({ open, onOpenChange, r, onDone }: DProps) {
  const { exec, pending, error } = useAction();
  const inHouse = r.status === "CHECKED_IN";
  const [form, setForm] = React.useState({ checkIn: r.checkIn, checkOut: r.checkOut, roomId: r.room?.id ?? null as string | null, adults: r.adults, children: r.children, rate: (r.rate / 100).toString(), notes: r.notes, reason: "" });
  React.useEffect(() => {
    if (open) setForm({ checkIn: r.checkIn, checkOut: r.checkOut, roomId: r.room?.id ?? null, adults: r.adults, children: r.children, rate: (r.rate / 100).toString(), notes: r.notes, reason: "" });
  }, [open, r]);
  const roomChanged = form.roomId !== (r.room?.id ?? null);
  const pickFrom = inHouse ? r.today : form.checkIn;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent wide title={inHouse ? "Extend or move room" : "Edit stay"} description={inHouse ? "Extending posts extra nights. Moving marks the old room dirty." : "Change dates, room, guests or rate."}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const rate = parseRupees(form.rate);
            exec(
              () =>
                updateReservationAction(r.id, {
                  checkIn: form.checkIn,
                  checkOut: form.checkOut,
                  roomId: form.roomId,
                  adults: form.adults,
                  children: form.children,
                  ratePaise: rate ?? undefined,
                  notes: form.notes,
                  reason: form.reason || undefined,
                }),
              { onSuccess: () => { onOpenChange(false); onDone?.(); } },
            );
          }}
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Arrival" htmlFor="es-in"><Input id="es-in" type="date" disabled={inHouse} value={form.checkIn} onChange={(e) => setForm({ ...form, checkIn: e.target.value })} /></Field>
            <Field label="Departure" htmlFor="es-out"><Input id="es-out" type="date" min={addDays(form.checkIn, 1)} value={form.checkOut} onChange={(e) => setForm({ ...form, checkOut: e.target.value })} /></Field>
            <Field label="Adults" htmlFor="es-ad"><Input id="es-ad" type="number" min={1} max={10} value={form.adults} onChange={(e) => setForm({ ...form, adults: Number(e.target.value) })} /></Field>
            <Field label="Children" htmlFor="es-ch"><Input id="es-ch" type="number" min={0} max={10} value={form.children} onChange={(e) => setForm({ ...form, children: Number(e.target.value) })} /></Field>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink-800">Room</span>
              {!inHouse && form.roomId && <Button type="button" size="sm" variant="ghost" onClick={() => setForm({ ...form, roomId: null })}>Unassign</Button>}
            </div>
            {form.checkOut > pickFrom ? (
              <RoomPicker checkIn={pickFrom} checkOut={form.checkOut} value={form.roomId} onChange={(id) => setForm({ ...form, roomId: id })} excludeReservationId={r.id} requireClean={inHouse} preferTypeId={r.roomType.id} />
            ) : (
              <p className="text-sm text-ink-500">Choose a later departure date.</p>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nightly rate (₹)" htmlFor="es-rate" hint={inHouse ? "Applies to nights added from now on." : undefined}><Input id="es-rate" inputMode="decimal" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></Field>
            <Field label={roomChanged ? "Reason for room change" : "Reason (optional)"} htmlFor="es-why"><Input id="es-why" required={roomChanged && inHouse} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          </div>
          <Field label="Notes" htmlFor="es-notes"><Textarea id="es-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending}>Save changes</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- cancel / no-show

export function CancelDialog({ open, onOpenChange, r, onDone, kind }: DProps & { kind: "cancel" | "noshow" }) {
  const { exec, pending, error } = useAction();
  const [reason, setReason] = React.useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={kind === "cancel" ? "Cancel reservation" : "Mark as no-show"} description={`${r.guest.name} · ${r.code}. This frees the room and is recorded in the audit log.`}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => reservationStatusAction(r.id, kind, reason), { successMessage: kind === "cancel" ? "Reservation cancelled" : "Marked as no-show", onSuccess: () => { onOpenChange(false); onDone?.(); } }); }}>
          <Field label="Reason" htmlFor="cx-r"><Textarea id="cx-r" required value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></Field>
          <FormError message={error} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Keep reservation</Button>
            <Button type="submit" variant="danger" loading={pending}>{kind === "cancel" ? "Cancel reservation" : "Mark no-show"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function HkIcon({ s }: { s: HousekeepingStatus }) {
  return s === "CLEAN" || s === "INSPECTED" ? <Sparkles className="size-3.5 text-clean" aria-hidden /> : <Brush className="size-3.5 text-dirty" aria-hidden />;
}
