import { BedDouble, CalendarCheck2, CalendarClock, CircleSlash, DoorClosed, DoorOpen, Sparkles, Wrench, Brush, UserX, Hourglass, ShieldCheck } from "lucide-react";
import type { HousekeepingStatus, ReservationStatus, TaskPriority } from "@prisma/client";
import { cn } from "@/lib/utils";

export const RES_STATUS: Record<ReservationStatus, { label: string; cls: string; bar: string; Icon: typeof BedDouble }> = {
  TENTATIVE: { label: "Tentative", cls: "bg-tentative-bg text-tentative border-tentative/25", bar: "bg-tentative-bg border-tentative/50 text-tentative border-dashed", Icon: Hourglass },
  CONFIRMED: { label: "Confirmed", cls: "bg-confirmed-bg text-confirmed border-confirmed/25", bar: "bg-confirmed-bg border-confirmed/45 text-confirmed", Icon: CalendarCheck2 },
  CHECKED_IN: { label: "In house", cls: "bg-inhouse-bg text-inhouse border-inhouse/25", bar: "bg-inhouse text-white border-inhouse", Icon: DoorOpen },
  CHECKED_OUT: { label: "Departed", cls: "bg-departed-bg text-departed border-departed/25", bar: "bg-departed-bg text-departed border-departed/30", Icon: DoorClosed },
  CANCELLED: { label: "Cancelled", cls: "bg-cancelled-bg text-cancelled border-cancelled/25", bar: "bg-cancelled-bg text-cancelled border-cancelled/30", Icon: CircleSlash },
  NO_SHOW: { label: "No-show", cls: "bg-cancelled-bg text-cancelled border-cancelled/25", bar: "bg-cancelled-bg text-cancelled border-cancelled/30", Icon: UserX },
};

export const HK_STATUS: Record<HousekeepingStatus | "MAINTENANCE", { label: string; cls: string; Icon: typeof BedDouble }> = {
  CLEAN: { label: "Clean", cls: "bg-clean-bg text-clean border-clean/25", Icon: Sparkles },
  INSPECTED: { label: "Inspected", cls: "bg-clean-bg text-clean border-clean/25", Icon: ShieldCheck },
  DIRTY: { label: "Dirty", cls: "bg-dirty-bg text-dirty border-dirty/25", Icon: Brush },
  IN_PROGRESS: { label: "Cleaning", cls: "bg-cleaning-bg text-cleaning border-cleaning/25", Icon: CalendarClock },
  MAINTENANCE: { label: "Out of order", cls: "hatch text-maint border-maint/30", Icon: Wrench },
};

export const PRIORITY: Record<TaskPriority, { label: string; cls: string }> = {
  URGENT: { label: "Urgent", cls: "bg-cancelled text-white" },
  HIGH: { label: "High", cls: "bg-dirty-bg text-dirty border border-dirty/30" },
  NORMAL: { label: "Normal", cls: "bg-ivory-200 text-ink-700 border border-line-strong" },
  LOW: { label: "Low", cls: "bg-ivory-100 text-ink-500 border border-line" },
};

export function ResStatus({ status, className }: { status: ReservationStatus; className?: string }) {
  const s = RES_STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium", s.cls, className)}>
      <s.Icon className="size-3.5" aria-hidden />
      {s.label}
    </span>
  );
}

export function RoomState({ status, className }: { status: HousekeepingStatus | "MAINTENANCE"; className?: string }) {
  const s = HK_STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium", s.cls, className)}>
      <s.Icon className="size-3.5" aria-hidden />
      {s.label}
    </span>
  );
}

export function PriorityTag({ p, className }: { p: TaskPriority; className?: string }) {
  const s = PRIORITY[p];
  return <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide", s.cls, className)}>{s.label}</span>;
}
