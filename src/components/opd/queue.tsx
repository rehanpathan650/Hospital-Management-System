"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CalendarClock, CalendarPlus, ChevronLeft, ChevronRight, CircleSlash, Clock, FileText, Footprints, HeartPulse, MonitorPlay, ReceiptIndianRupee, RefreshCw, Search, Stethoscope, UserCheck, UserPlus, UserX, X } from "lucide-react";
import type { AppointmentStatus, AppointmentType, Role } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/form";
import { Drawer } from "@/components/ui/drawer";
import { APPT, Chip } from "@/components/status";
import { motion } from "framer-motion";
import { ConfirmBadge, useConfirmations, useMotionPresets } from "@/components/motion";
import { useAction } from "@/components/use-action";
import { bookAction, cancelAppointmentAction, checkInAction, rescheduleAction, startConsultationAction, walkInAction } from "@/app/actions";
import { addDays, fmtDate, type ISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { PatientPicker, SlotPicker, type PatientHit } from "./pickers";

export type QueueAppt = {
  id: string; token: number; doctorId: string; type: AppointmentType; status: AppointmentStatus; slotTime: string | null; reason: string;
  checkedInAt: string | null; calledAt: string | null; completedAt: string | null; cancelReason: string | null;
  encounterId: string | null; vitalsTaken: boolean; invoiceId: string | null; invoicePaid: boolean;
  patient: { id: string; mrn: string; name: string; age: number; sex: string; phone: string };
};
export type QueueData = {
  today: ISODate; date: ISODate; nowISO: string; timezone: string; role: Role; myDoctorId: string | null;
  caps: { manage: boolean; consult: boolean; chart: boolean; vitals: boolean; register: boolean; billing: boolean };
  departments: { id: string; name: string; code: string }[];
  doctors: { id: string; name: string; departmentId: string; department: string; room: string; fee: number }[];
  appointments: QueueAppt[];
};
type Filters = { dept: string; doctor: string; status: string; q: string };
type DrawerState = null | { kind: "patient"; id: string } | { kind: "book"; walkIn: boolean; patient?: PatientHit };
type Confirm = (id: string, label: string) => void;

const ROW_CAP = 30;
const ts = (v: string | null) => (v ? new Date(v).getTime() : 0);
/** Worklist grouped by the existing visit states, in the order staff act on them. */
const GROUPS: { key: string; title: string; hint: string; statuses: AppointmentStatus[]; Icon: typeof Clock; tone: string; folded?: boolean; sort: (a: QueueAppt, b: QueueAppt) => number }[] = [
  { key: "with", title: "With doctor", hint: "In consultation now", statuses: ["IN_CONSULTATION"], Icon: Stethoscope, tone: "text-teal-700", sort: (a, b) => ts(a.calledAt) - ts(b.calledAt) },
  { key: "waiting", title: "Waiting", hint: "Longest wait first", statuses: ["CHECKED_IN"], Icon: Clock, tone: "text-warn", sort: (a, b) => ts(a.checkedInAt) - ts(b.checkedInAt) },
  { key: "arrive", title: "To arrive", hint: "By appointment time", statuses: ["BOOKED"], Icon: CalendarClock, tone: "text-ink-500", sort: (a, b) => (a.slotTime ?? "99").localeCompare(b.slotTime ?? "99") || a.token - b.token },
  { key: "seen", title: "Seen", hint: "Most recent first", statuses: ["COMPLETED"], Icon: UserCheck, tone: "text-ok", folded: true, sort: (a, b) => ts(b.completedAt) - ts(a.completedAt) },
  { key: "closed", title: "Cancelled & no-show", hint: "", statuses: ["CANCELLED", "NO_SHOW"], Icon: CircleSlash, tone: "text-ink-400", folded: true, sort: (a, b) => a.token - b.token },
];

/** Clock seeded from the server render time so SSR and hydration agree, then ticking on the client. */
function useNow(serverISO: string, intervalMs = 30000) {
  const [now, setNow] = React.useState(() => new Date(serverISO).getTime());
  React.useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/**
 * Keeps the visible queue stable while staff are reading or interacting.
 * "Interacting" = recent pointer, keyboard or scroll activity in the list
 * (last 6 s). Background refreshes that arrive then are held and offered as
 * "N updates · Show"; they apply automatically once the list is idle, and are
 * never held longer than 30 s. The user's own confirmed actions apply at once.
 */
const HOLD_IDLE_MS = 6000;
const HOLD_MAX_MS = 30000;

function useStableQueue(incoming: QueueAppt[]) {
  const [shown, setShown] = React.useState(incoming);
  const [held, setHeld] = React.useState<{ data: QueueAppt[]; since: number } | null>(null);
  const lastActivity = React.useRef(0);
  const applyNext = React.useRef(false);
  const interacting = () => Date.now() - lastActivity.current < HOLD_IDLE_MS;

  React.useEffect(() => {
    if (incoming === shown) return;
    if (applyNext.current || !interacting()) {
      applyNext.current = false;
      setShown(incoming);
      setHeld(null);
    } else setHeld((h) => ({ data: incoming, since: h?.since ?? Date.now() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

  // Release held updates once the list goes idle (or after the maximum hold).
  React.useEffect(() => {
    if (!held) return;
    const t = setInterval(() => {
      if (!interacting() || Date.now() - held.since > HOLD_MAX_MS) {
        setShown(held.data);
        setHeld(null);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [held]);

  const pendingCount = React.useMemo(() => {
    if (!held) return 0;
    const before = new Map(shown.map((a) => [a.id, a.status]));
    return Math.max(1, held.data.filter((a) => before.get(a.id) !== a.status).length);
  }, [held, shown]);

  const touch = () => { lastActivity.current = Date.now(); };
  const bind = { onPointerMove: touch, onPointerDown: touch, onKeyDown: touch, onScroll: touch, onFocus: touch };
  return {
    shown,
    pendingCount,
    apply: () => { if (held) { setShown(held.data); setHeld(null); } },
    /** The user's own action was confirmed — show its result straight away. */
    expectOwnUpdate: () => { applyNext.current = true; },
    bind,
  };
}

export function OpdQueue({ data, initial, prePatient = null }: { data: QueueData; initial: Filters & { open: string | null; book: boolean; walkin: boolean; slot?: string }; prePatient?: PatientHit | null }) {
  const router = useRouter();
  const now = useNow(data.nowISO);
  const [f, setF] = React.useState<Filters>({ dept: initial.dept, doctor: initial.doctor, status: initial.status, q: initial.q });
  const [drawer, setDrawer] = React.useState<DrawerState>(initial.open ? { kind: "patient", id: initial.open } : initial.book || initial.walkin ? { kind: "book", walkIn: initial.walkin, patient: prePatient ?? undefined } : null);
  const [lastRefresh, setLastRefresh] = React.useState(() => new Date(data.nowISO).getTime());
  const [showFilters, setShowFilters] = React.useState(false);
  const { confirmed, confirm } = useConfirmations();
  const m = useMotionPresets();
  // Finished visits are history, not work: folded by default so busy days stay light to render.
  const [unfolded, setUnfolded] = React.useState<Record<string, boolean>>({});
  const stable = useStableQueue(data.appointments);
  const appts = stable.shown;
  // Keep keyboard focus on the same visit when a refresh moves its row to another group
  // (the old row unmounts and focus would otherwise drop to <body>).
  const focusedRow = React.useRef<string | null>(null);
  React.useEffect(() => {
    const track = (e: FocusEvent) => { focusedRow.current = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-row]")?.dataset.row ?? null; };
    document.addEventListener("focusin", track);
    return () => document.removeEventListener("focusin", track);
  }, []);
  React.useLayoutEffect(() => {
    const id = focusedRow.current;
    if (!id || (document.activeElement && document.activeElement !== document.body)) return;
    const btn = Array.from(document.querySelectorAll<HTMLElement>(`[data-row="${id}"] button[data-patient]`)).find((b) => b.getClientRects().length);
    btn?.focus({ preventScroll: true });
  }, [appts]);
  const fmtTime = React.useMemo(() => new Intl.DateTimeFormat("en-GB", { timeZone: data.timezone, hour: "2-digit", minute: "2-digit" }), [data.timezone]);
  const isToday = data.date === data.today;

  // Filters and the open patient live in the URL (no refetch, no scroll jump).
  React.useEffect(() => {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(f)) { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k); }
    if (drawer?.kind === "patient") url.searchParams.set("open", drawer.id); else url.searchParams.delete("open");
    ["book", "walkin", "mine", "patient"].forEach((k) => url.searchParams.delete(k));
    window.history.replaceState(null, "", url.toString());
  }, [f, drawer]);

  // Live queue: soft refresh every 20 s (state, focus and scroll are kept).
  React.useEffect(() => {
    if (!isToday) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") { router.refresh(); setLastRefresh(Date.now()); } }, 20000);
    return () => clearInterval(t);
  }, [isToday, router]);

  const onConfirmed: Confirm = React.useCallback((id, label) => { stable.expectOwnUpdate(); confirm(id, label); }, [stable, confirm]);

  const doctors = data.doctors.filter((d) => (!f.dept || d.departmentId === f.dept) && (!f.doctor || d.id === f.doctor));
  const q = f.q.trim().toLowerCase();
  const visible = appts.filter((a) => (!f.status || a.status === f.status) && (!q || a.patient.name.toLowerCase().includes(q) || a.patient.mrn.toLowerCase().includes(q) || String(a.token) === q || a.patient.phone.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "§")));
  const counts = (list: QueueAppt[]) => ({ waiting: list.filter((a) => a.status === "CHECKED_IN").length, withDoctor: list.filter((a) => a.status === "IN_CONSULTATION").length, booked: list.filter((a) => a.status === "BOOKED").length, done: list.filter((a) => a.status === "COMPLETED").length });
  const all = counts(appts.filter((a) => doctors.some((d) => d.id === a.doctorId)));
  const selectedId = drawer?.kind === "patient" ? drawer.id : null;
  // The drawer always reads live data so it reflects confirmed changes immediately.
  const selected = selectedId ? data.appointments.find((a) => a.id === selectedId) ?? appts.find((a) => a.id === selectedId) ?? null : null;

  const lastOpened = React.useRef<string | null>(null);
  const open = (id: string, el: HTMLElement) => {
    lastOpened.current = id;
    document.querySelectorAll("[data-return-focus]").forEach((n) => n.removeAttribute("data-return-focus"));
    el.setAttribute("data-return-focus", "true");
    setDrawer({ kind: "patient", id });
  };
  const goDate = (d: string) => { const url = new URL(window.location.href); url.searchParams.set("date", d); url.searchParams.delete("open"); router.push(url.pathname + url.search, { scroll: false }); };
  const doctorIds = new Set(doctors.map((d) => d.id));
  const docOf = (id: string) => data.doctors.find((d) => d.id === id);
  const inScope = visible.filter((a) => doctorIds.has(a.doctorId));
  const waitingSince = appts.filter((a) => a.status === "CHECKED_IN" && a.checkedInAt && doctorIds.has(a.doctorId)).map((a) => new Date(a.checkedInAt!).getTime());
  const longest = waitingSince.length ? Math.max(0, Math.round((now - Math.min(...waitingSince)) / 60000)) : null;

  // After a confirmed change, keep keyboard focus on the same patient (the action button may have disappeared).
  const lastConfirmed = React.useRef<string | null>(null);
  React.useEffect(() => {
    const ids = Object.keys(confirmed);
    const id = ids[ids.length - 1];
    if (!id || id === lastConfirmed.current) return;
    lastConfirmed.current = id;
    if (drawer) return;
    requestAnimationFrame(() => {
      const btn = Array.from(document.querySelectorAll<HTMLElement>(`[data-row="${id}"] button[data-patient]`)).find((b) => b.getClientRects().length);
      if (btn && (document.activeElement === document.body || !document.activeElement?.closest("[data-row]"))) btn.focus({ preventScroll: true });
      btn?.scrollIntoView({ block: "nearest" });
    });
  }, [confirmed, drawer]);

  const timing = (a: QueueAppt) => {
    const waitedMin = a.checkedInAt && a.status === "CHECKED_IN" ? Math.max(0, Math.round((now - new Date(a.checkedInAt).getTime()) / 60000)) : a.checkedInAt && a.calledAt ? Math.round((new Date(a.calledAt).getTime() - new Date(a.checkedInAt).getTime()) / 60000) : null;
    const late = a.status === "BOOKED" && isToday && !!a.slotTime && a.slotTime < fmtTime.format(new Date(now));
    return { waitedMin, late, long: a.status === "CHECKED_IN" && (waitedMin ?? 0) >= 30, rising: a.status === "CHECKED_IN" && (waitedMin ?? 0) >= 15 };
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col md:h-dvh md:flex-none">
      {/* Primary actions stay in the same place on every visit */}
      <header className="no-print border-b border-line bg-paper-100 px-4 pt-3 md:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="mr-auto min-w-0">
            <div className="text-sm font-semibold text-teal-700">Live OPD queue</div>
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.015em] text-ink-900">{isToday ? "Today" : fmtDate(data.date, "weekday")}<span className="tnum ml-2 text-base font-normal text-ink-500">{fmtDate(data.date, "long")}</span></h1>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {data.caps.register && <Button asChild variant="primary" className="flex-1 sm:flex-none"><Link href="/patients/new?return=/opd"><UserPlus /> Register<span className="hidden sm:inline"> patient</span></Link></Button>}
            {data.caps.manage && <Button className="flex-1 sm:flex-none" onClick={() => setDrawer({ kind: "book", walkIn: false })}><CalendarPlus /> Book</Button>}
            {data.caps.manage && isToday && <Button className="flex-1 sm:flex-none" onClick={() => setDrawer({ kind: "book", walkIn: true })}><Footprints /> Walk-in</Button>}
            <Button asChild variant="ghost" size="icon" className="hidden sm:inline-flex"><a href="/display" target="_blank" aria-label="Open waiting-room display" title="Waiting-room display"><MonitorPlay /></a></Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 pb-3">
          <div className="flex w-full items-center gap-2 sm:hidden">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
              <Input aria-label="Find in queue" placeholder="Token, name, MRN" className="pl-8" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            </div>
            <Button aria-expanded={showFilters} aria-controls="queue-filters" onClick={() => setShowFilters((v) => !v)}>
              Filters{[f.dept, f.doctor, f.status].filter(Boolean).length ? ` (${[f.dept, f.doctor, f.status].filter(Boolean).length})` : ""}
            </Button>
          </div>
          <div id="queue-filters" className={cn("w-full flex-wrap items-center gap-2 sm:flex sm:w-auto", showFilters ? "flex" : "hidden")}>
          <div className="flex items-center" role="group" aria-label="Date">
            <Button size="icon" variant="ghost" aria-label="Previous day" onClick={() => goDate(addDays(data.date, -1))}><ChevronLeft /></Button>
            <Input type="date" aria-label="Queue date" className="h-8 w-[140px]" value={data.date} onChange={(e) => e.target.value && goDate(e.target.value)} />
            <Button size="icon" variant="ghost" aria-label="Next day" onClick={() => goDate(addDays(data.date, 1))}><ChevronRight /></Button>
            {!isToday && <Button size="sm" variant="ghost" onClick={() => goDate(data.today)}>Today</Button>}
          </div>
          <Select aria-label="Department" className="h-8 w-full sm:w-[160px]" value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value, doctor: "" })}>
            <option value="">All departments</option>
            {data.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <Select aria-label="Doctor" className="h-8 w-[calc(50%-4px)] sm:w-[170px]" value={f.doctor} onChange={(e) => setF({ ...f, doctor: e.target.value })}>
            <option value="">All doctors</option>
            {data.doctors.filter((d) => !f.dept || d.departmentId === f.dept).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <Select aria-label="Status" className="h-8 w-[calc(50%-4px)] sm:w-[140px]" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="">All statuses</option>
            {(Object.keys(APPT) as AppointmentStatus[]).map((s) => <option key={s} value={s}>{APPT[s].label}</option>)}
          </Select>
          <div className="relative hidden w-full sm:block sm:max-w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-ink-400" aria-hidden />
            <Input aria-label="Find in queue" placeholder="Token, name, MRN" className="h-8 pl-8" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          </div>
          </div>
          <div className="tnum ml-auto flex items-center gap-2 text-xs text-ink-500">
            {stable.pendingCount > 0 ? (
              <button onClick={stable.apply} className="inline-flex items-center gap-1 rounded-full bg-navy-900 px-2.5 py-1 font-semibold text-white hover:bg-navy-700" aria-live="polite">
                <RefreshCw className="size-3.5" aria-hidden />{stable.pendingCount} update{stable.pendingCount === 1 ? "" : "s"} · Show
              </button>
            ) : isToday ? (
              <button className="inline-flex min-h-8 items-center gap-1 rounded px-2 hover:bg-paper-200 hover:text-ink-900" onClick={() => { stable.expectOwnUpdate(); router.refresh(); setLastRefresh(Date.now()); }} title="Refresh now" aria-label="Refresh queue now">
                <RefreshCw className="size-3.5" aria-hidden />Updated {Math.max(0, Math.round((now - lastRefresh) / 1000))}s ago
              </button>
            ) : null}
          </div>
        </div>
        {/* Compact summary strip: counts that help staff act; each one filters the worklist */}
        <dl className="tnum -mx-4 grid grid-cols-5 border-t border-line text-center md:-mx-6" aria-label="Queue summary">
          {[
            { k: "CHECKED_IN", label: "Waiting", value: all.waiting, tone: all.waiting ? "text-warn" : "" },
            { k: "", label: "Longest wait", value: longest === null ? "—" : fmtWait(longest), tone: (longest ?? 0) >= 30 ? "text-alert" : "" },
            { k: "IN_CONSULTATION", label: "With doctor", value: all.withDoctor, tone: "text-teal-700" },
            { k: "BOOKED", label: "To arrive", value: all.booked, tone: "" },
            { k: "COMPLETED", label: "Seen", value: all.done, tone: "" },
          ].map((m) => (
            <div key={m.label} className="border-r border-line last:border-r-0">
              <button
                type="button"
                disabled={!m.k}
                aria-pressed={!!m.k && f.status === m.k}
                onClick={() => m.k && setF({ ...f, status: f.status === m.k ? "" : m.k })}
                className={cn("flex w-full flex-col items-center py-1.5 hover:bg-paper-200 disabled:cursor-default disabled:hover:bg-transparent", m.k && f.status === m.k && "bg-teal-50")}
              >
                <dt className="order-2 text-xs text-ink-500">{m.label}</dt>
                <dd className={cn("order-1 text-lg font-semibold leading-tight text-ink-900", m.tone)}>{m.value}</dd>
              </button>
            </div>
          ))}
        </dl>
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin" id="queue-scroll" data-board-keep-open {...stable.bind}>
        {doctors.length === 0 && <p className="p-10 text-center text-ink-500">No doctors match these filters.</p>}
        {doctors.length > 0 && inScope.length === 0 && (
          <p className="m-6 rounded-lg border border-dashed border-line-strong p-8 text-center text-sm text-ink-500">{q || f.status ? "No visits match these filters." : "No visits on this day yet."}</p>
        )}
        {GROUPS.map((g) => {
          const list = inScope.filter((a) => g.statuses.includes(a.status)).sort(g.sort);
          if (!list.length) return null;
          // Long groups render the first rows (the ones to act on next) until staff ask for all of them.
          const capped = !unfolded[`all-${g.key}`] && list.length > ROW_CAP;
          const shown = capped ? list.slice(0, ROW_CAP).concat(list.slice(ROW_CAP).filter((a) => a.id === selectedId || confirmed[a.id])) : list;
          const folded = !!g.folded && !unfolded[g.key] && !g.statuses.includes(f.status as AppointmentStatus) && !list.some((a) => a.id === selectedId || confirmed[a.id]);
          return (
            <section key={g.key} aria-labelledby={`grp-${g.key}`} className="pb-2">
              <h2 id={`grp-${g.key}`} className="sticky top-0 z-10 flex items-center gap-2 border-y border-line bg-paper-200/95 px-4 py-2 text-[15px] font-bold text-ink-900 backdrop-blur md:px-6">
                <g.Icon className={cn("size-3.5", g.tone)} aria-hidden />{g.title}<span className="tnum rounded-full bg-paper-50 px-1.5 text-xs text-ink-500">{list.length}</span>
                <span className="ml-auto hidden font-normal normal-case tracking-normal text-ink-500 sm:inline">{g.hint}</span>
                {g.folded && (
                  <button type="button" aria-expanded={!folded} aria-controls={`grp-body-${g.key}`} onClick={() => setUnfolded((u) => ({ ...u, [g.key]: folded }))} className="ml-auto rounded px-2 py-0.5 font-medium normal-case tracking-normal text-teal-700 hover:bg-paper-50 sm:ml-2">
                    {folded ? "Show" : "Hide"}
                  </button>
                )}
              </h2>
              {!folded && <div id={`grp-body-${g.key}`}>
              {/* Desktop: dense worklist */}
              <div className="hidden px-4 pt-2 md:block md:px-6">
                <table className="w-full table-fixed text-sm">
                  <thead><tr className="text-left text-xs text-ink-500"><th className="w-[76px] pb-1 pl-1 font-medium">Token</th><th className="pb-1 font-medium">Patient</th><th className="pb-1 font-medium">Doctor</th><th className="pb-1 font-medium">Appt</th><th className="pb-1 font-medium">Arrived</th><th className="pb-1 font-medium">Waiting</th><th className="pb-1 font-medium"><span className="sr-only">Status and next action</span></th></tr></thead>
                  <tbody>
                    {shown.map((a) => {
                      const t = timing(a);
                      const d = docOf(a.doctorId);
                      return (
                        <motion.tr
                          key={a.id}
                          data-row={a.id}
                          {...(confirmed[a.id] ? m.highlight : {})}
                          className={cn("border-b border-line last:border-0 hover:bg-paper-200/60", selectedId === a.id && "bg-teal-50", (a.status === "CANCELLED" || a.status === "NO_SHOW") && "text-ink-400")}
                        >
                          <td className="w-[76px] py-3 pl-1"><Token a={a} /></td>
                          <td className="min-w-0 py-3 pr-3">
                            <PatientButton a={a} onOpen={open} />
                            <span className="tnum block truncate text-xs text-ink-500">{a.patient.mrn} · {a.patient.age}y {a.patient.sex.charAt(0)}{a.type === "WALK_IN" ? " · Walk-in" : ""}{a.reason ? ` · ${a.reason}` : ""}</span>
                          </td>
                          <td className="w-[19%] min-w-0 py-3 pr-3"><span className="block truncate text-ink-700" title={d?.name}>{d?.name}</span><span className="block truncate text-xs text-ink-500">{d?.room}</span></td>
                          <td className="tnum w-[56px] py-3">{a.slotTime ?? <span className="text-ink-400">—</span>}</td>
                          <td className="tnum w-[64px] py-3">{a.checkedInAt ? fmtTime.format(new Date(a.checkedInAt)) : t.late ? <span className="font-medium text-warn">Late</span> : <span className="text-ink-400">—</span>}</td>
                          <td className="tnum w-[78px] py-3"><Waiting t={t} /></td>
                          <td className="w-[236px] py-3 pr-1">
                            <div className="flex items-center justify-between gap-2">
                              {confirmed[a.id] ? <ConfirmBadge show label={confirmed[a.id]} /> : <RowFact a={a} />}
                              {!confirmed[a.id] && <NextAction a={a} data={data} onOpen={(el) => open(a.id, el)} onConfirmed={onConfirmed} />}
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {/* Mobile: cards with the action beside the status it depends on */}
              <ul className="flex flex-col gap-2 px-4 pt-2 md:hidden">
                {shown.map((a) => {
                  const t = timing(a);
                  const d = docOf(a.doctorId);
                  return (
                    <motion.li key={a.id} data-row={a.id} {...(confirmed[a.id] ? m.highlight : {})} className={cn("rounded-lg border border-line bg-paper-50 p-3", selectedId === a.id && "border-teal-500 bg-teal-50", (a.status === "CANCELLED" || a.status === "NO_SHOW") && "opacity-70")}>
                      <div className="flex items-start gap-3">
                        <Token a={a} />
                        <div className="min-w-0 flex-1">
                          <PatientButton a={a} onOpen={open} />
                          <p className="truncate text-xs text-ink-500">{d?.name} · {d?.room}</p>
                          <p className="tnum mt-1 flex flex-wrap items-center gap-x-3 text-xs text-ink-700">
                            <span>Appt {a.slotTime ?? "walk-in"}</span>
                            <span>{a.checkedInAt ? `Arrived ${fmtTime.format(new Date(a.checkedInAt))}` : t.late ? <b className="text-warn">Late</b> : "Not arrived"}</span>
                            <Waiting t={t} />
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {confirmed[a.id] ? <ConfirmBadge show label={confirmed[a.id]} /> : <RowFact a={a} />}
                        {!confirmed[a.id] && <NextAction a={a} data={data} onOpen={(el) => open(a.id, el)} onConfirmed={onConfirmed} />}
                      </div>
                    </motion.li>
                  );
                })}
              </ul>
              {capped && (
                <div className="px-4 pt-2 md:px-6">
                  <Button size="sm" variant="ghost" onClick={() => setUnfolded((u) => ({ ...u, [`all-${g.key}`]: true }))}>Show all {list.length} in {g.title.toLowerCase()}</Button>
                </div>
              )}
              </div>}
            </section>
          );
        })}
      </div>

      <Drawer
        open={!!drawer}
        onClose={() => setDrawer(null)}
        label={drawer?.kind === "book" ? (drawer.walkIn ? "Add walk-in" : "Book appointment") : selected ? `${selected.patient.name}, token ${selected.token}` : "Visit"}
        contentKey={drawer?.kind === "patient" ? drawer.id : drawer?.kind ?? "none"}
        returnFocusTo={lastOpened.current ? `[data-row="${lastOpened.current}"] button[data-patient]` : null}
      >
        {drawer?.kind === "patient" && selected && <PatientDrawer a={selected} data={data} now={now} confirmedLabel={confirmed[selected.id]} onConfirmed={onConfirmed} onClose={() => setDrawer(null)} />}
        {drawer?.kind === "patient" && !selected && (
          <div className="p-5"><p className="text-sm text-ink-500">This visit isn&apos;t on the selected date.</p><Button className="mt-3" onClick={() => setDrawer(null)}>Close</Button></div>
        )}
        {drawer?.kind === "book" && <BookDrawer data={data} walkIn={drawer.walkIn} initialPatient={drawer.patient ?? null} defaultDoctor={f.doctor} initialSlot={initial.slot} onClose={() => setDrawer(null)} onDone={(id) => { onConfirmed(id, "Added"); setDrawer({ kind: "patient", id }); }} />}
      </Drawer>
    </div>
  );
}

function Token({ a }: { a: QueueAppt }) {
  const tone =
    a.status === "IN_CONSULTATION" ? "bg-teal-600 text-white" :
    a.status === "CHECKED_IN" ? "bg-navy-900 text-white" :
    a.status === "BOOKED" ? "border-2 border-navy-900/70 bg-paper-50 text-navy-900" :
    a.status === "COMPLETED" ? "bg-paper-200 text-ink-500" :
    "hatch text-ink-500 line-through decoration-2";
  return (
    <span className={cn("token-face tnum inline-grid h-11 min-w-12 shrink-0 place-items-center rounded-lg px-1.5 text-[22px] leading-none", tone)} aria-label={`Token ${a.token}`}>
      {a.token}
    </span>
  );
}

function PatientButton({ a, onOpen }: { a: QueueAppt; onOpen: (id: string, el: HTMLElement) => void }) {
  return (
    <button
      data-patient
      title={a.patient.name}
      className="block max-w-full truncate rounded-sm text-left text-[16px] font-semibold text-ink-900 underline-offset-4 hover:text-teal-700 hover:underline"
      onClick={(e) => onOpen(a.id, e.currentTarget)}
      aria-label={`Open ${a.patient.name}, token ${a.token}`}
    >
      {a.patient.name}
    </button>
  );
}

const fmtWait = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`);

function Waiting({ t }: { t: { waitedMin: number | null; long: boolean; rising?: boolean } }) {
  if (t.waitedMin === null) return <span className="text-ink-400">—</span>;
  return (
    <span className={cn("tnum inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-semibold", t.long ? "bg-alert-bg text-alert" : t.rising ? "bg-warn-bg text-warn" : "text-ink-700")}>
      <Clock className="size-4" aria-hidden />
      {fmtWait(t.waitedMin)}{t.long && <span className="sr-only"> (long wait)</span>}
    </span>
  );
}

/** Inside a state group the state is already the heading; the row shows the fact that changes what staff do next. */
function RowFact({ a }: { a: QueueAppt }) {
  if (a.status === "CHECKED_IN") return a.vitalsTaken ? <span className="text-xs font-medium text-ok">Vitals done</span> : <span className="text-xs font-medium text-warn">Vitals pending</span>;
  if (a.status === "COMPLETED") return a.invoicePaid ? <span className="text-xs font-medium text-ok">Paid</span> : a.invoiceId ? <span className="text-xs font-medium text-alert">Bill due</span> : null;
  if (a.status === "CANCELLED" || a.status === "NO_SHOW") return <Chip s={APPT[a.status]} />;
  return null;
}

function NextAction({ a, data, onOpen, onConfirmed, inDrawer, size = "sm" }: { a: QueueAppt; data: QueueData; onOpen: (el: HTMLElement) => void; onConfirmed: Confirm; inDrawer?: boolean; size?: "sm" | "lg" }) {
  const router = useRouter();
  const { exec, pending } = useAction();
  const mine = a.doctorId === data.myDoctorId;
  const full = inDrawer ? "w-full" : "";
  if (a.status === "BOOKED" && data.caps.manage && data.date === data.today) {
    return <Button size={size} className={full} variant="primary" loading={pending} onClick={() => exec(() => checkInAction(a.id), { successMessage: `Token ${a.token} checked in`, onSuccess: () => onConfirmed(a.id, "Checked in") })}><UserCheck /> Check in</Button>;
  }
  if (a.status === "CHECKED_IN" && data.caps.consult && mine) {
    return <Button size={size} className={full} variant="primary" loading={pending} onClick={() => exec(() => startConsultationAction(a.id), { refresh: false, onSuccess: (d) => { onConfirmed(a.id, "Called in"); router.push(`/patients/${d.patientId}?encounter=${d.encounterId}`); } })}><Stethoscope /> Call in</Button>;
  }
  if (a.status === "CHECKED_IN" && data.caps.vitals && !a.vitalsTaken && !data.caps.consult) {
    return <Button size={size} className={full} asChild><Link href={`/patients/${a.patient.id}?encounter=${a.encounterId}#vitals`}><HeartPulse /> Record vitals</Link></Button>;
  }
  if (a.status === "IN_CONSULTATION" && data.caps.chart && a.encounterId) {
    return <Button size={size} className={full} asChild variant={mine ? "primary" : "secondary"}><Link href={`/patients/${a.patient.id}?encounter=${a.encounterId}`}><FileText /> {mine ? "Continue" : "Chart"}</Link></Button>;
  }
  if (a.status === "COMPLETED" && data.caps.billing && a.invoiceId && !a.invoicePaid) {
    return <Button size={size} className={full} asChild variant={inDrawer ? "primary" : "secondary"}><Link href={`/billing/${a.invoiceId}`}><ReceiptIndianRupee /> Collect payment</Link></Button>;
  }
  if (inDrawer) return null;
  return <Button size="sm" variant="secondary" onClick={(e) => onOpen(e.currentTarget)}>Open</Button>;
}

function PatientDrawer({ a, data, now, confirmedLabel, onConfirmed, onClose }: { a: QueueAppt; data: QueueData; now: number; confirmedLabel?: string; onConfirmed: Confirm; onClose: () => void }) {
  const [mode, setMode] = React.useState<null | "reschedule" | "cancel" | "noshow">(null);
  const doc = data.doctors.find((d) => d.id === a.doctorId);
  const fmtTime = new Intl.DateTimeFormat("en-GB", { timeZone: data.timezone, hour: "2-digit", minute: "2-digit" });
  const waited = a.checkedInAt && a.status === "CHECKED_IN" ? Math.max(0, Math.round((now - new Date(a.checkedInAt).getTime()) / 60000)) : null;
  // One line of decision context, placed directly above the primary action.
  const context =
    a.status === "BOOKED" ? (a.slotTime ? `Booked for ${a.slotTime}` : "Booked") :
    a.status === "CHECKED_IN" ? `Waiting ${waited ?? 0} min${a.vitalsTaken ? " · vitals recorded" : " · vitals pending"}` :
    a.status === "IN_CONSULTATION" ? `With ${doc?.name ?? "doctor"} since ${a.calledAt ? fmtTime.format(new Date(a.calledAt)) : "—"}` :
    a.status === "COMPLETED" ? (a.invoicePaid ? "Visit complete · invoice paid" : "Visit complete · payment due") :
    a.cancelReason ?? APPT[a.status].label;
  return (
    <>
      <div className="flex items-start gap-3 border-b border-line px-4 pb-3 pt-3 md:px-5 md:pt-4">
        <Button size="icon" variant="ghost" className="-ml-1 md:hidden" onClick={onClose} aria-label="Back to queue"><ArrowLeft /></Button>
        <span className="tnum grid h-12 min-w-12 place-items-center rounded-lg bg-navy-900 px-2 text-xl font-bold text-white" aria-label={`Token ${a.token}`}>{a.token}</span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-semibold leading-tight text-ink-900">{a.patient.name}</h2>
          <p className="tnum text-sm text-ink-500">{a.patient.mrn} · {a.patient.age}y · {a.patient.sex.toLowerCase()} · <a href={`tel:${a.patient.phone}`} className="whitespace-nowrap hover:underline">{a.patient.phone}</a></p>
        </div>
        <Button size="icon" variant="ghost" className="hidden md:inline-flex" onClick={onClose} aria-label="Close (Esc)"><X /></Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 scrollbar-thin md:px-5">
        {/* Decision block: status, the one fact that matters, and the action */}
        <section aria-label="Next step" className="rounded-lg border border-line bg-paper-100 p-3">
          <div className="flex flex-wrap items-center gap-2">
            {confirmedLabel ? <ConfirmBadge show label={confirmedLabel} /> : <Chip s={APPT[a.status]} />}
            {a.type === "WALK_IN" && <span className="rounded-full border border-line px-2 py-0.5 text-xs">Walk-in</span>}
          </div>
          <p className={cn("tnum mt-2 text-sm", (waited ?? 0) >= 30 ? "font-semibold text-alert" : "text-ink-700")}>{context}</p>
          {!confirmedLabel && <div className="mt-3"><NextAction a={a} data={data} onOpen={() => {}} onConfirmed={onConfirmed} inDrawer size="lg" /></div>}
        </section>

        <dl className="mt-4 grid grid-cols-[104px_1fr] gap-y-1.5 text-sm">
          <dt className="text-ink-500">Doctor</dt><dd>{doc?.name} <span className="text-ink-500">· {doc?.department} · {doc?.room}</span></dd>
          <dt className="text-ink-500">Date</dt><dd className="tnum">{fmtDate(data.date, "long")}</dd>
          <dt className="text-ink-500">Appointment</dt><dd className="tnum">{a.slotTime ?? "Walk-in (no slot)"}</dd>
          <dt className="text-ink-500">Arrived</dt><dd className="tnum">{a.checkedInAt ? fmtTime.format(new Date(a.checkedInAt)) : "—"}</dd>
          <dt className="text-ink-500">Called in</dt><dd className="tnum">{a.calledAt ? fmtTime.format(new Date(a.calledAt)) : "—"}</dd>
          {a.reason && <><dt className="text-ink-500">Reason</dt><dd>{a.reason}</dd></>}
        </dl>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {data.caps.manage && a.status === "BOOKED" && (
            <>
              <Button size="sm" onClick={() => setMode("reschedule")}><CalendarClock /> Reschedule</Button>
              <Button size="sm" variant="ghost" onClick={() => setMode("cancel")}><CircleSlash /> Cancel</Button>
              {data.date <= data.today && <Button size="sm" variant="ghost" onClick={() => setMode("noshow")}><UserX /> No-show</Button>}
            </>
          )}
          {data.caps.chart && <Button size="sm" asChild><Link href={`/patients/${a.patient.id}${a.encounterId ? `?encounter=${a.encounterId}` : ""}`}><FileText /> Open chart</Link></Button>}
          {!data.caps.chart && <Button size="sm" asChild><Link href={`/patients/${a.patient.id}`}>Patient record</Link></Button>}
          {data.caps.billing && a.invoiceId && a.status !== "COMPLETED" && <Button size="sm" asChild><Link href={`/billing/${a.invoiceId}`}><ReceiptIndianRupee /> Invoice</Link></Button>}
        </div>
        {mode === "reschedule" && <Reschedule a={a} data={data} onDone={() => { setMode(null); onConfirmed(a.id, "Rescheduled"); }} onCancel={() => setMode(null)} />}
        {(mode === "cancel" || mode === "noshow") && <CancelForm a={a} kind={mode} onDone={() => { setMode(null); onConfirmed(a.id, mode === "cancel" ? "Cancelled" : "No-show recorded"); }} onCancel={() => setMode(null)} />}
      </div>
    </>
  );
}

function Reschedule({ a, data, onDone, onCancel }: { a: QueueAppt; data: QueueData; onDone: () => void; onCancel: () => void }) {
  const { exec, pending, error } = useAction();
  const [date, setDate] = React.useState(data.date < data.today ? data.today : data.date);
  const [doctorId, setDoctorId] = React.useState(a.doctorId);
  const [slot, setSlot] = React.useState("");
  return (
    <form className="mt-5 flex flex-col gap-3 rounded-lg border border-line p-3" onSubmit={(e) => { e.preventDefault(); exec(() => rescheduleAction(a.id, { date, slotTime: slot, doctorId }), { onSuccess: onDone }); }}>
      <h3 className="text-sm font-semibold">Reschedule</h3>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Date" htmlFor="rs-d"><Input id="rs-d" type="date" min={data.today} value={date} onChange={(e) => { setDate(e.target.value); setSlot(""); }} /></Field>
        <Field label="Doctor" htmlFor="rs-doc"><Select id="rs-doc" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setSlot(""); }}>{data.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
      </div>
      <SlotPicker doctorId={doctorId} date={date} value={slot} onChange={setSlot} />
      <FormError message={error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onCancel}>Back</Button><Button type="submit" variant="primary" loading={pending} disabled={!slot}>Move appointment</Button></div>
    </form>
  );
}

function CancelForm({ a, kind, onDone, onCancel }: { a: QueueAppt; kind: "cancel" | "noshow"; onDone: () => void; onCancel: () => void }) {
  const { exec, pending, error } = useAction();
  const [reason, setReason] = React.useState(kind === "noshow" ? "Did not arrive" : "");
  return (
    <form className="mt-5 flex flex-col gap-3 rounded-lg border border-alert/30 p-3" onSubmit={(e) => { e.preventDefault(); exec(() => cancelAppointmentAction(a.id, kind, reason), { onSuccess: onDone }); }}>
      <h3 className="text-sm font-semibold">{kind === "cancel" ? "Cancel appointment" : "Mark as no-show"}</h3>
      <Field label="Reason" htmlFor="cx-r"><Textarea id="cx-r" required value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></Field>
      <FormError message={error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onCancel}>Keep</Button><Button type="submit" variant="danger" loading={pending}>{kind === "cancel" ? "Cancel appointment" : "Mark no-show"}</Button></div>
    </form>
  );
}

function BookDrawer({ data, walkIn, initialPatient, defaultDoctor, initialSlot = "", onClose, onDone }: { data: QueueData; walkIn: boolean; initialPatient: PatientHit | null; defaultDoctor: string; initialSlot?: string; onClose: () => void; onDone: (id: string) => void }) {
  const { exec, pending, error } = useAction();
  const [patient, setPatient] = React.useState<PatientHit | null>(initialPatient);
  const [walk, setWalk] = React.useState(walkIn);
  const [dept, setDept] = React.useState(data.doctors.find((d) => d.id === defaultDoctor)?.departmentId ?? "");
  const [doctorId, setDoctorId] = React.useState(defaultDoctor || "");
  const [date, setDate] = React.useState(data.date < data.today ? data.today : data.date);
  // A slot chosen on the schedule arrives preselected; the picker still shows availability.
  const [slot, setSlot] = React.useState(/^\d{2}:\d{2}$/.test(initialSlot) ? initialSlot : "");
  const [reason, setReason] = React.useState("");
  const doc = data.doctors.find((d) => d.id === doctorId);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    exec(() => (walk ? walkInAction({ patientId: patient.id, doctorId, reason }) : bookAction({ patientId: patient.id, doctorId, date, slotTime: slot, reason })), {
      onSuccess: (d) => (date === data.date || walk ? onDone(d.id) : onClose()),
      successMessage: walk ? "Walk-in checked in" : undefined,
    });
  };
  return (
    <>
      <div className="flex items-start gap-2 border-b border-line px-4 pb-3 pt-3 md:px-5 md:pt-4">
        <Button size="icon" variant="ghost" className="-ml-1 md:hidden" onClick={onClose} aria-label="Back to queue"><ArrowLeft /></Button>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-teal-700">{walk ? "Token now · checked in on save" : "Slot-based booking"}</div>
          <h2 className="text-lg font-semibold">{walk ? "Add walk-in" : "Book appointment"}</h2>
        </div>
        <Button size="icon" variant="ghost" className="hidden md:inline-flex" onClick={onClose} aria-label="Close (Esc)"><X /></Button>
      </div>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 scrollbar-thin md:px-5">
          {data.date === data.today && (
            <div role="radiogroup" aria-label="Visit type" className="grid grid-cols-2 gap-1 rounded-lg bg-paper-200 p-1">
              {([[false, "Book a slot"], [true, "Walk-in now"]] as const).map(([v, l]) => (
                <button key={l} type="button" role="radio" aria-checked={walk === v} onClick={() => setWalk(v)} className={cn("min-h-9 rounded-md text-sm font-medium", walk === v ? "bg-paper-50 text-ink-900 shadow-sm" : "text-ink-500")}>{l}</button>
              ))}
            </div>
          )}
          <Field label="Patient"><PatientPicker value={patient} onChange={setPatient} canRegister={data.caps.register} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Department" htmlFor="bk-dep"><Select id="bk-dep" value={dept} onChange={(e) => { setDept(e.target.value); setDoctorId(""); setSlot(""); }}><option value="">Any</option>{data.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
            <Field label="Doctor" htmlFor="bk-doc"><Select id="bk-doc" required value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setSlot(""); }}><option value="">Choose…</option>{data.doctors.filter((d) => !dept || d.departmentId === dept).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          </div>
          {!walk && (
            <>
              <Field label="Date" htmlFor="bk-date"><Input id="bk-date" type="date" min={data.today} value={date} onChange={(e) => { setDate(e.target.value); setSlot(""); }} /></Field>
              <Field label="Slot"><SlotPicker doctorId={doctorId} date={date} value={slot} onChange={setSlot} /></Field>
            </>
          )}
          <Field label="Reason for visit (optional)" htmlFor="bk-r"><Input id="bk-r" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Fever for 3 days" /></Field>
          {doc && <p className="tnum text-xs text-ink-500">Consultation fee ₹{(doc.fee / 100).toFixed(0)} is added to the invoice at check-in.</p>}
          <FormError message={error} />
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-4 py-3 md:px-5">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={pending} disabled={!patient || !doctorId || (!walk && !slot)}>{walk ? "Issue token & check in" : "Book"}</Button>
        </div>
      </form>
    </>
  );
}
