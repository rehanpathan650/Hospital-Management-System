import {
  CalendarCheck2, UserCheck, Stethoscope, CheckCircle2, CircleSlash, UserX, FlaskConical, TestTube2, Loader, BadgeCheck, BedDouble, Bookmark, User, SprayCan, Ban, FileText, FilePen, Pill, ReceiptIndianRupee,
} from "lucide-react";
import type { AppointmentStatus, BedStatus, LabStatus, NoteStatus, PrescriptionStatus, InvoiceStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

type S = { label: string; cls: string; Icon: typeof User };
const chip = "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium";

export const APPT: Record<AppointmentStatus, S> = {
  BOOKED: { label: "Booked", cls: "bg-info-bg text-info border-info/25", Icon: CalendarCheck2 },
  CHECKED_IN: { label: "Waiting", cls: "bg-warn-bg text-warn border-warn/30", Icon: UserCheck },
  IN_CONSULTATION: { label: "With doctor", cls: "bg-teal-50 text-teal-700 border-teal-500/30", Icon: Stethoscope },
  COMPLETED: { label: "Done", cls: "bg-ok-bg text-ok border-ok/25", Icon: CheckCircle2 },
  CANCELLED: { label: "Cancelled", cls: "bg-muted-bg text-muted border-muted/25", Icon: CircleSlash },
  NO_SHOW: { label: "No-show", cls: "bg-alert-bg text-alert border-alert/25", Icon: UserX },
};

export const LAB: Record<LabStatus, S> = {
  ORDERED: { label: "Ordered", cls: "bg-info-bg text-info border-info/25", Icon: FlaskConical },
  SAMPLE_COLLECTED: { label: "Sample collected", cls: "bg-violet-bg text-violet border-violet/25", Icon: TestTube2 },
  PROCESSING: { label: "Processing", cls: "bg-warn-bg text-warn border-warn/30", Icon: Loader },
  VERIFIED: { label: "Verified", cls: "bg-ok-bg text-ok border-ok/25", Icon: BadgeCheck },
  CANCELLED: { label: "Cancelled", cls: "bg-muted-bg text-muted border-muted/25", Icon: CircleSlash },
};

export const BED: Record<BedStatus, S & { tile: string }> = {
  AVAILABLE: { label: "Available", cls: "bg-ok-bg text-ok border-ok/25", tile: "border-ok/40 bg-ok-bg/60", Icon: BedDouble },
  RESERVED: { label: "Reserved", cls: "bg-info-bg text-info border-info/25", tile: "border-info/40 border-dashed bg-info-bg/60", Icon: Bookmark },
  OCCUPIED: { label: "Occupied", cls: "bg-navy-900 text-white border-navy-900", tile: "border-navy-700 bg-paper-50", Icon: User },
  CLEANING: { label: "Cleaning", cls: "bg-warn-bg text-warn border-warn/30", tile: "border-warn/50 bg-warn-bg/70", Icon: SprayCan },
  OUT_OF_SERVICE: { label: "Out of service", cls: "hatch text-muted border-muted/30", tile: "hatch border-muted/40", Icon: Ban },
};

export const NOTE: Record<NoteStatus, S> = {
  DRAFT: { label: "Draft", cls: "bg-warn-bg text-warn border-warn/30", Icon: FilePen },
  SIGNED: { label: "Signed", cls: "bg-ok-bg text-ok border-ok/25", Icon: FileText },
};

export const RX: Record<PrescriptionStatus, S> = {
  DRAFT: { label: "Draft", cls: "bg-warn-bg text-warn border-warn/30", Icon: FilePen },
  AUTHORIZED: { label: "Awaiting dispense", cls: "bg-info-bg text-info border-info/25", Icon: Pill },
  DISPENSED: { label: "Dispensed", cls: "bg-ok-bg text-ok border-ok/25", Icon: CheckCircle2 },
  CANCELLED: { label: "Cancelled", cls: "bg-muted-bg text-muted border-muted/25", Icon: CircleSlash },
};

export const INVOICE: Record<InvoiceStatus, S> = {
  OPEN: { label: "Balance due", cls: "bg-alert-bg text-alert border-alert/25", Icon: ReceiptIndianRupee },
  PAID: { label: "Paid", cls: "bg-ok-bg text-ok border-ok/25", Icon: CheckCircle2 },
  VOID: { label: "Void", cls: "bg-muted-bg text-muted border-muted/25", Icon: CircleSlash },
};

export function Chip({ s, className, label }: { s: S; className?: string; label?: string }) {
  return (
    <span className={cn(chip, s.cls, className)}>
      <s.Icon className="size-3.5" aria-hidden />
      {label ?? s.label}
    </span>
  );
}
