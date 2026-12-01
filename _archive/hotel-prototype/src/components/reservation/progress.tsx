import { Check } from "lucide-react";
import type { ReservationStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "CHECKED_IN", label: "Checked in" },
  { key: "CHECKED_OUT", label: "Checked out" },
] as const;

export function StayProgress({ status, className }: { status: ReservationStatus; className?: string }) {
  if (status === "CANCELLED" || status === "NO_SHOW") {
    return <p className={cn("text-sm text-cancelled", className)}>{status === "CANCELLED" ? "Cancelled" : "No-show"} — this stay is closed.</p>;
  }
  const idx = status === "TENTATIVE" ? -1 : STEPS.findIndex((s) => s.key === status);
  return (
    <ol className={cn("flex items-center gap-1", className)} aria-label="Stay progress">
      {STEPS.map((s, i) => {
        const done = i < idx || (i === idx && status === "CHECKED_OUT");
        const current = i === idx && status !== "CHECKED_OUT";
        return (
          <li key={s.key} className="flex flex-1 items-center gap-1" aria-current={current ? "step" : undefined}>
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-full border text-[10px] font-semibold",
                done ? "border-ink-900 bg-ink-900 text-ivory-50" : current ? "border-brass-500 bg-brass-50 text-brass-700" : "border-line-strong text-ink-400",
              )}
            >
              {done ? <Check className="size-3" aria-hidden /> : i + 1}
            </span>
            <span className={cn("whitespace-nowrap text-[12px]", current ? "font-semibold text-ink-900" : done ? "text-ink-700" : "text-ink-400")}>{s.label}</span>
            {i < STEPS.length - 1 && <span className={cn("mx-1 h-px flex-1", i < idx ? "bg-ink-900" : "bg-line-strong")} aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}
