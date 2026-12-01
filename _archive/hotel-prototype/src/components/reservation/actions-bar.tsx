"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, BedDouble, CalendarCog, CircleSlash, DoorOpen, DoorClosed, IndianRupee, Plus, Printer, UserX, BadgeCheck, Undo2, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/use-action";
import { reservationStatusAction } from "@/app/actions";
import type { ReservationDetail } from "@/lib/queries";
import { CancelDialog, ChargeDialog, CheckInDialog, CheckoutDialog, EditStayDialog, PaymentDialog, RefundDialog } from "./dialogs";
import { FormError } from "@/components/ui/form";

type Open = null | "checkin" | "payment" | "charge" | "discount" | "checkout" | "edit" | "cancel" | "noshow" | "refund";

export function ReservationActions({ r, isManager, onChanged, layout = "panel", initialOpen = null }: { r: ReservationDetail; isManager: boolean; onChanged?: () => void; layout?: "panel" | "page"; initialOpen?: Open }) {
  const [open, setOpen] = React.useState<Open>(initialOpen);
  const { exec, pending, error } = useAction();
  const n = r.next;
  const canBill = !!r.billing;
  const active = r.status === "CONFIRMED" || r.status === "TENTATIVE" || r.status === "CHECKED_IN";
  const preArrival = r.status === "CONFIRMED" || r.status === "TENTATIVE";

  const primary = () => {
    switch (n.kind) {
      case "confirm":
        return exec(() => reservationStatusAction(r.id, "confirm"), { successMessage: "Reservation confirmed", onSuccess: onChanged });
      case "assign":
        return setOpen(r.checkIn <= r.today ? "checkin" : "edit");
      case "checkin":
        return setOpen("checkin");
      case "payment":
        return setOpen("payment");
      case "checkout":
        return setOpen("checkout");
      case "invoice":
        return window.open(`/print/invoice/${r.id}`, "_blank", "noopener");
    }
  };
  const PrimaryIcon = { confirm: BadgeCheck, assign: BedDouble, checkin: DoorOpen, payment: IndianRupee, checkout: DoorClosed, invoice: Printer, none: CalendarCog }[n.kind];
  const primaryDisabled = n.kind === "none" || (n.kind === "checkin" && !!n.blocked && !r.room) || ((n.kind === "payment" || n.kind === "checkout") && !canBill);

  const done = () => onChanged?.();

  return (
    <div className="flex flex-col gap-3">
      {n.blocked && (
        <div role="status" className="flex gap-2 rounded-md border border-dirty/30 bg-dirty-bg px-3 py-2 text-sm text-dirty">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{n.blocked}</span>
        </div>
      )}
      <div className={layout === "page" ? "flex flex-wrap items-center gap-2" : "flex flex-col gap-2"}>
        <Button variant={n.blocked ? "secondary" : "primary"} size="lg" className={layout === "panel" ? "w-full" : ""} onClick={primary} loading={pending} disabled={primaryDisabled}>
          <PrimaryIcon /> {n.blocked && n.kind === "checkin" ? "Check in (choose a clean room)" : n.label}
        </Button>
        {n.hint && <p className="text-xs text-ink-500">{n.hint}</p>}
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap gap-1.5">
        {active && (
          <Button size="sm" onClick={() => setOpen("edit")}>
            <CalendarCog /> {r.status === "CHECKED_IN" ? "Extend / move" : "Edit / move"}
          </Button>
        )}
        {canBill && r.status !== "CANCELLED" && r.status !== "NO_SHOW" && (r.status !== "CHECKED_OUT" || isManager) && (
          <>
            <Button size="sm" onClick={() => setOpen("charge")}><Plus /> Charge</Button>
            <Button size="sm" onClick={() => setOpen("discount")}><Percent /> Discount</Button>
            {n.kind !== "payment" && (r.billing!.summary.projectedBalance > 0) && <Button size="sm" onClick={() => setOpen("payment")}><IndianRupee /> Payment</Button>}
          </>
        )}
        {r.status === "CHECKED_IN" && n.kind !== "checkout" && <Button size="sm" onClick={() => setOpen("checkout")}><DoorClosed /> Check out</Button>}
        {canBill && isManager && r.billing!.summary.paid - r.billing!.summary.refunded > 0 && <Button size="sm" onClick={() => setOpen("refund")}><Undo2 /> Refund</Button>}
        {canBill && (r.status === "CHECKED_IN" || r.status === "CHECKED_OUT") && n.kind !== "invoice" && (
          <Button size="sm" asChild><Link href={`/print/invoice/${r.id}`} target="_blank"><Printer /> Invoice</Link></Button>
        )}
        {preArrival && <Button size="sm" variant="ghost" onClick={() => setOpen("cancel")}><CircleSlash /> Cancel</Button>}
        {preArrival && r.checkIn <= r.today && <Button size="sm" variant="ghost" onClick={() => setOpen("noshow")}><UserX /> No-show</Button>}
      </div>

      {open === "checkin" && <CheckInDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} />}
      {open === "payment" && <PaymentDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} />}
      {open === "refund" && <RefundDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} />}
      {open === "charge" && <ChargeDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} kind="ADDON" />}
      {open === "discount" && <ChargeDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} kind="DISCOUNT" />}
      {open === "checkout" && <CheckoutDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} isManager={isManager} />}
      {open === "edit" && <EditStayDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} />}
      {(open === "cancel" || open === "noshow") && <CancelDialog open onOpenChange={(o) => !o && setOpen(null)} r={r} onDone={done} kind={open} />}
    </div>
  );
}
