"use client";

import * as React from "react";
import { BellRing, Brush, CheckCircle2, Play, RotateCcw, Sparkles, Wrench, Clock } from "lucide-react";
import type { HousekeepingStatus, TaskPriority, TaskStatus } from "@prisma/client";
import { PriorityTag, RoomState } from "@/components/status";
import { useAction } from "@/components/use-action";
import { taskAction } from "@/app/actions";
import { cn } from "@/lib/utils";

export type HkTask = {
  id: string;
  roomId: string;
  room: string;
  floor: number;
  roomType: string;
  roomStatus: HousekeepingStatus | "MAINTENANCE";
  type: string;
  priority: TaskPriority;
  status: TaskStatus;
  notes: string;
  startedAt: string | null;
  arrival: { when: "today" | "tomorrow"; eta: string | null } | null;
  occupancy: "Vacant" | "Occupied" | "Departing";
  blockReason: string | null;
};

type Filter = "all" | "arrivals" | "mine";

export function HousekeepingQueue({ tasks, doneToday, userName }: { tasks: HkTask[]; doneToday: number; today: string; userName: string }) {
  const [filter, setFilter] = React.useState<Filter>("all");
  const [recent, setRecent] = React.useState<{ id: string; room: string } | null>(null);
  const forArrivals = tasks.filter((t) => t.arrival);
  const inProgress = tasks.filter((t) => t.status === "IN_PROGRESS");
  const shown = filter === "arrivals" ? forArrivals : filter === "mine" ? inProgress : tasks;
  const pinned = filter === "all" ? shown.filter((t) => t.arrival) : [];
  const rest = filter === "all" ? shown.filter((t) => !t.arrival) : shown;
  const floors = new Map<number, HkTask[]>();
  for (const t of rest) floors.set(t.floor, [...(floors.get(t.floor) ?? []), t]);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <header className="sticky top-0 z-20 border-b border-line bg-ivory-100/95 px-4 pb-2 pt-4 backdrop-blur">
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-brass-700">Housekeeping</div>
            <h1 className="font-serif text-[26px] leading-tight">Room queue</h1>
          </div>
          <p className="tnum text-right text-xs text-ink-500">
            <span className="block text-base font-semibold text-ink-900">{tasks.length} open</span>
            {doneToday} cleaned this shift
          </p>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-ivory-200 p-1" role="tablist" aria-label="Filter tasks">
          {([
            ["all", `All · ${tasks.length}`],
            ["arrivals", `For arrivals · ${forArrivals.length}`],
            ["mine", `In progress · ${inProgress.length}`],
          ] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={cn("min-h-10 rounded-md px-2 text-[13px] font-medium", filter === k ? "bg-ivory-50 text-ink-900 shadow-sm" : "text-ink-500")}>
              {label}
            </button>
          ))}
        </div>
      </header>

      {recent && (
        <div role="status" className="animate-fade-in mx-4 mt-3 flex items-center justify-between rounded-md bg-ink-900 px-3 py-2 text-sm text-ivory-50">
          <span><Sparkles className="mr-1 inline size-4 text-brass-300" aria-hidden />Room {recent.room} marked clean</span>
          <UndoButton id={recent.id} onDone={() => setRecent(null)} />
        </div>
      )}

      <div className="flex flex-col gap-5 px-4 py-4">
        {shown.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong px-6 py-12 text-center">
            <CheckCircle2 className="size-8 text-clean" aria-hidden />
            <p className="font-serif text-xl">All clear</p>
            <p className="text-sm text-ink-500">{filter === "all" ? "No rooms are waiting. New tasks appear here when guests check out." : "Nothing in this view."}</p>
          </div>
        )}
        {pinned.length > 0 && (
          <section aria-labelledby="hk-arr">
            <h2 id="hk-arr" className="mb-2 flex items-center gap-1.5 font-sans text-[12px] font-semibold uppercase tracking-[0.1em] text-dirty">
              <BellRing className="size-4" aria-hidden /> Needed for arrivals
            </h2>
            <ul className="flex flex-col gap-2.5">{pinned.map((t) => <TaskCard key={t.id} t={t} onCleaned={setRecent} />)}</ul>
          </section>
        )}
        {[...floors.entries()].sort(([a], [b]) => a - b).map(([floor, list]) => (
          <section key={floor} aria-labelledby={`hk-f${floor}`}>
            <h2 id={`hk-f${floor}`} className="mb-2 font-sans text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-500">{floor === 0 ? "Ground floor" : `Floor ${floor}`} · {list.length}</h2>
            <ul className="flex flex-col gap-2.5">{list.map((t) => <TaskCard key={t.id} t={t} onCleaned={setRecent} />)}</ul>
          </section>
        ))}
      </div>
      <p className="px-4 pb-6 text-center text-xs text-ink-500">Signed in as {userName}. Guest details and billing are not shown in housekeeping.</p>
    </div>
  );
}

function UndoButton({ id, onDone }: { id: string; onDone: () => void }) {
  const { exec, pending } = useAction();
  return (
    <button className="font-medium text-brass-300 underline-offset-2 hover:underline disabled:opacity-60" disabled={pending} onClick={() => exec(() => taskAction(id, "reopen"), { onSuccess: onDone, successMessage: "Undone — room is dirty again" })}>
      <RotateCcw className="mr-1 inline size-3.5" aria-hidden />Undo
    </button>
  );
}

function TaskCard({ t, onCleaned }: { t: HkTask; onCleaned: (r: { id: string; room: string }) => void }) {
  const { exec, pending, error } = useAction();
  const [which, setWhich] = React.useState<"start" | "clean" | null>(null);
  const blocked = t.roomStatus === "MAINTENANCE";
  const minutes = t.startedAt ? Math.max(0, Math.round((Date.now() - new Date(t.startedAt).getTime()) / 60000)) : null;
  const run = (a: "start" | "clean") => {
    setWhich(a);
    exec(() => taskAction(t.id, a), { onSuccess: () => a === "clean" && onCleaned({ id: t.id, room: t.room }), successMessage: a === "start" ? `Room ${t.room}: cleaning started` : undefined });
  };
  return (
    <li className={cn("animate-fade-in overflow-hidden rounded-xl border bg-ivory-50 shadow-[0_1px_0_rgba(23,28,40,0.05)]", t.arrival?.when === "today" ? "border-dirty/40" : "border-line", t.status === "IN_PROGRESS" && "border-cleaning/50")}>
      <div className="px-4 pb-3 pt-3">
        {/* First line: room · task · priority */}
        <div className="flex items-center gap-3">
          <span className="tnum text-[28px] font-semibold leading-none">{t.room}</span>
          <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{t.type}</span>
          <PriorityTag p={t.priority} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
          <RoomState status={t.roomStatus} />
          <span>{t.roomType}</span>
          <span aria-hidden>·</span>
          <span className={cn(t.occupancy !== "Vacant" && "font-medium text-ink-700")}>{t.occupancy}</span>
          {t.arrival && (
            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium", t.arrival.when === "today" ? "bg-dirty text-white" : "bg-tentative-bg text-tentative")}>
              <BellRing className="size-3" aria-hidden />Arrival {t.arrival.when}{t.arrival.eta ? ` ${t.arrival.eta}` : ""}
            </span>
          )}
          {minutes !== null && t.status === "IN_PROGRESS" && <span className="inline-flex items-center gap-1 text-cleaning"><Clock className="size-3" aria-hidden />{minutes} min</span>}
        </div>
        {t.notes && <p className="mt-2 rounded-md bg-ivory-200 px-2.5 py-1.5 text-sm text-ink-700">{t.notes}</p>}
        {blocked && <p className="mt-2 flex items-center gap-1 text-sm text-maint"><Wrench className="size-4" aria-hidden />Out of order: {t.blockReason}</p>}
        {error && <p role="alert" className="mt-2 text-sm text-cancelled">{error}</p>}
      </div>
      <div className="grid grid-cols-2 border-t border-line">
        <button
          onClick={() => run("start")}
          disabled={pending || t.status === "IN_PROGRESS"}
          className={cn("flex min-h-14 items-center justify-center gap-2 border-r border-line text-[15px] font-semibold transition-colors", t.status === "IN_PROGRESS" ? "bg-cleaning-bg text-cleaning" : "text-ink-800 hover:bg-ivory-200 active:bg-ivory-300")}
          aria-label={`Start cleaning room ${t.room}`}
        >
          {pending && which === "start" ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : t.status === "IN_PROGRESS" ? <Brush className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
          {t.status === "IN_PROGRESS" ? "Cleaning…" : "Start cleaning"}
        </button>
        <button
          onClick={() => run("clean")}
          disabled={pending}
          className="flex min-h-14 items-center justify-center gap-2 bg-ink-900 text-[15px] font-semibold text-ivory-50 transition-colors hover:bg-ink-700 active:bg-ink-800 disabled:opacity-60"
          aria-label={`Mark room ${t.room} clean`}
        >
          {pending && which === "clean" ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : <Sparkles className="size-5 text-brass-300" aria-hidden />}
          Mark clean
        </button>
      </div>
    </li>
  );
}
