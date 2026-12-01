"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Plus, Wrench, Crown, IndianRupee, LayoutGrid, List, UserPlus, Keyboard } from "lucide-react";
import type { HousekeepingStatus, ReservationStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Select, Input } from "@/components/ui/form";
import { Dialog } from "@/components/ui/dialog";
import { RES_STATUS, HK_STATUS, ResStatus, RoomState } from "@/components/status";
import { addDays, diffDays, fmtDate, type ISODate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { ReservationPanel } from "@/components/reservation/panel";
import { DraftPanel } from "@/components/reservation/draft-panel";

export type BoardData = {
  today: ISODate;
  start: ISODate;
  days: number;
  typeId: string;
  statuses: ReservationStatus[];
  types: { id: string; name: string; code: string; baseRate: number; capacity: number }[];
  rooms: { id: string; number: string; floor: number; typeId: string; typeCode: string; typeName: string; hk: HousekeepingStatus; openTask: boolean }[];
  bookings: { id: string; code: string; roomId: string; checkIn: ISODate; checkOut: ISODate; status: ReservationStatus; guest: string; vip: boolean; balance: number; adults: number }[];
  unassigned: { id: string; code: string; checkIn: ISODate; checkOut: ISODate; status: ReservationStatus; guest: string; typeId: string; typeName: string }[];
  blocks: { id: string; roomId: string; start: ISODate; end: ISODate; reason: string }[];
};

type PanelState = { mode: "view"; id: string } | { mode: "draft"; roomId: string | null; checkIn: ISODate } | null;

const ROOM_COL = 140;
const colWidth = (days: number) => (days <= 7 ? 112 : days <= 14 ? 72 : days <= 21 ? 56 : 46);

export function RoomBoard({ data, initialOpen }: { data: BoardData; initialOpen: string | null }) {
  const router = useRouter();
  const [panel, setPanel] = React.useState<PanelState>(initialOpen ? { mode: "view", id: initialOpen } : null);
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [listDay, setListDay] = React.useState<ISODate>(data.today);
  const [focus, setFocus] = React.useState<{ r: number; c: number }>({ r: 0, c: Math.max(0, Math.min(data.days - 1, diffDays(data.start, data.today))) });
  const scroller = React.useRef<HTMLDivElement>(null);
  const COL = colWidth(data.days);
  const dates = React.useMemo(() => Array.from({ length: data.days }, (_, i) => addDays(data.start, i)), [data.start, data.days]);
  const end = addDays(data.start, data.days);
  const todayIdx = diffDays(data.start, data.today);

  // Narrow screens default to the day list.
  React.useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setView("list");
  }, []);

  // Preserve horizontal/vertical scroll per range across navigation.
  const scrollKey = `board-scroll:${data.start}:${data.days}:${data.typeId}`;
  React.useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let saved: { x: number; y: number } | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(scrollKey) ?? "null");
    } catch {}
    if (saved) {
      el.scrollLeft = saved.x;
      el.scrollTop = saved.y;
    } else if (todayIdx > 2) {
      el.scrollLeft = (todayIdx - 1) * COL;
    }
    const onScroll = () => {
      try {
        sessionStorage.setItem(scrollKey, JSON.stringify({ x: el.scrollLeft, y: el.scrollTop }));
      } catch {}
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scrollKey, todayIdx, COL, view]);

  // Keep ?r= in the URL so a reservation panel is linkable, without re-rendering the board.
  const syncUrl = React.useCallback((id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("r", id);
    else url.searchParams.delete("r");
    window.history.replaceState(window.history.state, "", url.toString());
  }, []);

  const openBooking = (id: string, origin?: HTMLElement | null) => {
    origin?.setAttribute("data-return-focus", "true");
    setPanel({ mode: "view", id });
    syncUrl(id);
  };
  const openDraft = (roomId: string | null, checkIn: ISODate, origin?: HTMLElement | null) => {
    origin?.setAttribute("data-return-focus", "true");
    setPanel({ mode: "draft", roomId, checkIn });
    syncUrl(null);
  };
  const closePanel = () => {
    setPanel(null);
    syncUrl(null);
  };

  const nav = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(window.location.search);
    p.delete("r");
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") p.delete(k);
      else p.set(k, v);
    }
    router.push(`/board?${p.toString()}`, { scroll: false });
  };

  const floors = React.useMemo(() => {
    const m = new Map<number, BoardData["rooms"]>();
    for (const r of data.rooms) m.set(r.floor, [...(m.get(r.floor) ?? []), r]);
    return [...m.entries()];
  }, [data.rooms]);

  const flatRooms = data.rooms;
  const occupantOn = (roomId: string, d: ISODate) => data.bookings.find((b) => b.roomId === roomId && b.checkIn <= d && d < b.checkOut && b.status !== "CHECKED_OUT") ?? data.bookings.find((b) => b.roomId === roomId && b.checkIn <= d && d < b.checkOut);
  const blockOn = (roomId: string, d: ISODate) => data.blocks.find((b) => b.roomId === roomId && b.start <= d && d < b.end);

  const activateCell = (r: number, c: number, el: HTMLElement | null) => {
    const room = flatRooms[r];
    const d = dates[c];
    if (!room || !d) return;
    const b = occupantOn(room.id, d);
    if (b) return openBooking(b.id, el);
    if (blockOn(room.id, d)) return;
    openDraft(room.id, d, el);
  };

  const onGridKey = (e: React.KeyboardEvent) => {
    const { r, c } = focus;
    let nr = r, nc = c;
    if (e.key === "ArrowRight") nc = Math.min(dates.length - 1, c + 1);
    else if (e.key === "ArrowLeft") nc = Math.max(0, c - 1);
    else if (e.key === "ArrowDown") nr = Math.min(flatRooms.length - 1, r + 1);
    else if (e.key === "ArrowUp") nr = Math.max(0, r - 1);
    else if (e.key === "Home") nc = 0;
    else if (e.key === "End") nc = dates.length - 1;
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activateCell(r, c, e.target as HTMLElement);
      return;
    } else return;
    e.preventDefault();
    setFocus({ r: nr, c: nc });
    requestAnimationFrame(() => document.getElementById(`cell-${nr}-${nc}`)?.focus());
  };

  // Global shortcut: N for a new reservation (not while typing).
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (panel || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        openDraft(null, data.today >= data.start && data.today < end ? data.today : data.start);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, data.today, data.start, end]);

  let rowIndex = -1;

  return (
    <div className="flex h-dvh min-h-0 flex-col max-md:h-[calc(100dvh-56px)]">
      {/* Toolbar */}
      <header className="no-print flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-ivory-100 px-4 py-2.5 md:px-5">
        <div className="mr-auto min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-brass-700">Room Board</div>
          <h1 className="font-serif text-[22px] leading-tight">
            {fmtDate(data.start)} – {fmtDate(addDays(end, -1))}
          </h1>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Date range">
          <Button size="icon" variant="ghost" aria-label="Previous week" onClick={() => nav({ start: addDays(data.start, -7) })}>
            <ChevronLeft />
          </Button>
          <Button size="sm" onClick={() => { try { sessionStorage.removeItem(scrollKey); } catch {} nav({ start: addDays(data.today, -2) }); }}>Today</Button>
          <Button size="icon" variant="ghost" aria-label="Next week" onClick={() => nav({ start: addDays(data.start, 7) })}>
            <ChevronRight />
          </Button>
          <label className="sr-only" htmlFor="board-start">Start date</label>
          <Input id="board-start" type="date" className="h-8 w-[136px]" value={data.start} onChange={(e) => e.target.value && nav({ start: e.target.value })} />
          <label className="sr-only" htmlFor="board-days">Days shown</label>
          <Select id="board-days" className="h-8 w-[92px]" value={String(data.days)} onChange={(e) => nav({ days: e.target.value })}>
            {[7, 14, 21, 30].map((d) => <option key={d} value={d}>{d} days</option>)}
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <label className="sr-only" htmlFor="board-type">Room type</label>
          <Select id="board-type" className="h-8 w-[150px]" value={data.typeId} onChange={(e) => nav({ type: e.target.value || null })}>
            <option value="">All room types</option>
            {data.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <label className="sr-only" htmlFor="board-status">Reservation status</label>
          <Select id="board-status" className="h-8 w-[150px]" value={data.statuses.join(",")} onChange={(e) => nav({ status: e.target.value || null })}>
            <option value="">Active + departed</option>
            <option value="CONFIRMED,TENTATIVE">Upcoming only</option>
            <option value="CHECKED_IN">In house only</option>
            <option value="TENTATIVE">Tentative only</option>
            <option value="CANCELLED,NO_SHOW">Cancelled / no-show</option>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <div className="hidden rounded-md border border-line-strong p-0.5 sm:flex" role="group" aria-label="View">
            <button aria-pressed={view === "grid"} onClick={() => setView("grid")} className={cn("flex items-center gap-1 rounded px-2 py-1 text-xs font-medium", view === "grid" ? "bg-ink-900 text-ivory-50" : "text-ink-700 hover:bg-ivory-200")}>
              <LayoutGrid className="size-3.5" aria-hidden /> Grid
            </button>
            <button aria-pressed={view === "list"} onClick={() => setView("list")} className={cn("flex items-center gap-1 rounded px-2 py-1 text-xs font-medium", view === "list" ? "bg-ink-900 text-ivory-50" : "text-ink-700 hover:bg-ivory-200")}>
              <List className="size-3.5" aria-hidden /> Day list
            </button>
          </div>
          <Button size="sm" asChild><Link href="/reservations/new?walkin=1"><UserPlus /> Walk-in</Link></Button>
          <Button size="sm" variant="primary" onClick={(e) => openDraft(null, data.today >= data.start && data.today < end ? data.today : data.start, e.currentTarget)}>
            <Plus /> New <kbd className="ml-1 hidden rounded border border-ivory-50/30 px-1 text-[10px] lg:inline">N</kbd>
          </Button>
        </div>
      </header>

      {data.unassigned.length > 0 && (
        <div className="no-print flex items-center gap-2 overflow-x-auto border-b border-line bg-tentative-bg/50 px-4 py-2 text-sm scrollbar-thin md:px-5">
          <span className="shrink-0 font-medium text-tentative">{data.unassigned.length} without a room</span>
          {data.unassigned.map((u) => (
            <button key={u.id} onClick={(e) => openBooking(u.id, e.currentTarget)} className="shrink-0 rounded-full border border-tentative/30 bg-ivory-50 px-2.5 py-0.5 text-xs hover:border-tentative">
              <span className="font-medium">{u.guest}</span> <span className="tnum text-ink-500">· {u.typeName} · {fmtDate(u.checkIn)}–{fmtDate(u.checkOut)}</span>
            </button>
          ))}
        </div>
      )}

      {view === "grid" ? (
        <div ref={scroller} className="relative min-h-0 flex-1 overflow-auto scrollbar-thin" data-board-keep-open>
          {data.rooms.length === 0 ? (
            <div className="p-10 text-center text-ink-500">No rooms match these filters. <button className="text-brass-700 underline" onClick={() => nav({ type: null, status: null })}>Clear filters</button></div>
          ) : (
            <div role="grid" aria-label="Room board. Use arrow keys to move between rooms and nights; Enter opens a booking or starts a new one." aria-rowcount={flatRooms.length + 1} aria-colcount={dates.length + 1} className="relative" style={{ width: ROOM_COL + dates.length * COL }} onKeyDown={onGridKey}>
              {/* Date header */}
              <div role="row" className="sticky top-0 z-30 flex border-b border-line-strong bg-ivory-100">
                <div role="columnheader" className="sticky left-0 z-10 flex shrink-0 items-end border-r border-line-strong bg-ivory-100 px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-ink-500" style={{ width: ROOM_COL }}>
                  Room
                </div>
                {dates.map((d, i) => {
                  const wd = new Date(d + "T00:00:00Z").getUTCDay();
                  const isToday = d === data.today;
                  return (
                    <div key={d} role="columnheader" aria-label={fmtDate(d, "long")} className={cn("relative flex shrink-0 flex-col items-center justify-end border-r border-line py-1.5", (wd === 0 || wd === 6) && "bg-ivory-200/60", isToday && "text-brass-700")} style={{ width: COL }}>
                      <span className="text-[11px] uppercase tracking-wide text-ink-500">{fmtDate(d, "weekday")}</span>
                      <span className={cn("tnum text-[15px] font-semibold leading-tight", isToday ? "text-brass-700" : "text-ink-800")}>{fmtDate(d, "day")}</span>
                      {(i === 0 || d.endsWith("-01")) && <span className="text-[10px] text-ink-400">{new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"))}</span>}
                      {isToday && <span className="absolute inset-x-1 bottom-0 h-[3px] rounded-t bg-brass-500" aria-hidden />}
                    </div>
                  );
                })}
              </div>

              {floors.map(([floor, rooms]) => (
                <div key={floor} role="rowgroup" aria-label={`Floor ${floor}`}>
                  <div className="flex h-7 items-center border-b border-line bg-ivory-200" role="presentation">
                    <div className="sticky left-0 z-10 bg-ivory-200 px-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">
                      {floor === 0 ? "Ground floor" : `Floor ${floor}`} <span className="font-normal normal-case tracking-normal">· {rooms.length} rooms</span>
                    </div>
                  </div>
                  {rooms.map((room) => {
                    rowIndex += 1;
                    const ri = rowIndex;
                    const rBookings = data.bookings.filter((b) => b.roomId === room.id);
                    const rBlocks = data.blocks.filter((b) => b.roomId === room.id);
                    const blockedToday = rBlocks.some((b) => b.start <= data.today && data.today < b.end);
                    const hk = HK_STATUS[blockedToday ? "MAINTENANCE" : room.hk];
                    return (
                      <div key={room.id} role="row" aria-rowindex={ri + 2} className="group/row flex h-12 border-b border-line">
                        <div role="rowheader" className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-line-strong bg-ivory-50 px-3 group-hover/row:bg-ivory-200" style={{ width: ROOM_COL }}>
                          <span className="tnum w-10 text-[15px] font-semibold text-ink-900">{room.number}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11px] text-ink-500" title={room.typeName}>{room.typeCode}</span>
                            <span className={cn("mt-0.5 inline-flex items-center gap-0.5 rounded-sm px-1 text-[10px] font-medium", hk.cls)} title={`Housekeeping: ${hk.label}`}>
                              <hk.Icon className="size-3" aria-hidden />
                              {hk.label}
                            </span>
                          </span>
                        </div>
                        <div className="relative shrink-0" style={{ width: dates.length * COL }}>
                          {/* cells */}
                          {dates.map((d, ci) => {
                            const wd = new Date(d + "T00:00:00Z").getUTCDay();
                            const occ = rBookings.find((b) => b.checkIn <= d && d < b.checkOut);
                            const blk = rBlocks.find((b) => b.start <= d && d < b.end);
                            const label = `Room ${room.number}, ${fmtDate(d, "long")}: ${occ ? `${occ.guest}, ${RES_STATUS[occ.status].label}. Enter to open.` : blk ? `Out of order — ${blk.reason}.` : "Available. Enter to start a booking."}`;
                            const isFocus = focus.r === ri && focus.c === ci;
                            return (
                              <button
                                key={d}
                                id={`cell-${ri}-${ci}`}
                                role="gridcell"
                                tabIndex={isFocus ? 0 : -1}
                                aria-label={label}
                                onFocus={() => setFocus({ r: ri, c: ci })}
                                onClick={(e) => (occ ? openBooking(occ.id, e.currentTarget) : blk ? null : openDraft(room.id, d, e.currentTarget))}
                                className={cn(
                                  "absolute top-0 h-full border-r border-line/70 text-transparent transition-colors focus-visible:z-20 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brass-500",
                                  (wd === 0 || wd === 6) && "bg-ivory-200/40",
                                  !occ && !blk && "hover:bg-brass-50 [&:hover>span]:opacity-100",
                                )}
                                style={{ left: ci * COL, width: COL }}
                              >
                                {!occ && !blk && <span className="pointer-events-none absolute inset-0 grid place-items-center text-brass-500 opacity-0" aria-hidden><Plus className="size-4" /></span>}
                              </button>
                            );
                          })}
                          {/* today line */}
                          {todayIdx >= 0 && todayIdx < dates.length && <div className="pointer-events-none absolute inset-y-0 z-[15] w-px bg-brass-500/70" style={{ left: todayIdx * COL + COL / 2 }} aria-hidden />}
                          {/* maintenance */}
                          {rBlocks.map((b) => {
                            const s = Math.max(0, diffDays(data.start, b.start));
                            const e = Math.min(dates.length, diffDays(data.start, b.end));
                            const left = s * COL + (b.start >= data.start ? COL / 2 : 0) + 1;
                            const right = e * COL + (b.end <= end ? COL / 2 : 0) - 1;
                            return (
                              <div key={b.id} className="hatch pointer-events-none absolute top-1.5 bottom-1.5 z-10 flex items-center gap-1 overflow-hidden rounded border border-maint/40 px-1.5 text-[11px] font-medium text-maint" style={{ left, width: Math.max(8, right - left) }} title={`Out of order: ${b.reason}`}>
                                <Wrench className="size-3.5 shrink-0" aria-hidden />
                                <span className="truncate bg-maint-bg/80 px-0.5">Out of order · {b.reason}</span>
                              </div>
                            );
                          })}
                          {/* bookings */}
                          {rBookings.map((b) => {
                            const s = Math.max(0, diffDays(data.start, b.checkIn));
                            const e = Math.min(dates.length, diffDays(data.start, b.checkOut));
                            const clipL = b.checkIn < data.start;
                            const clipR = b.checkOut > end;
                            const left = s * COL + (clipL ? 0 : COL / 2) + 1;
                            const right = e * COL + (clipR ? 0 : COL / 2) - 1;
                            const width = Math.max(10, right - left);
                            const st = RES_STATUS[b.status];
                            const selected = panel?.mode === "view" && panel.id === b.id;
                            return (
                              <button
                                key={b.id}
                                tabIndex={-1}
                                aria-hidden
                                onClick={(ev) => openBooking(b.id, ev.currentTarget)}
                                title={`${b.guest} · ${st.label} · ${fmtDate(b.checkIn)}–${fmtDate(b.checkOut)}${b.balance > 0 ? ` · ${formatMoney(b.balance)} due` : ""}`}
                                className={cn(
                                  "absolute top-1.5 bottom-1.5 z-10 flex items-center gap-1 overflow-hidden border px-1.5 text-left text-[12px] font-medium shadow-[0_1px_0_rgba(23,28,40,0.06)] transition-[box-shadow,transform] duration-100 hover:-translate-y-px hover:shadow-md",
                                  st.bar,
                                  clipL ? "rounded-l-none border-l-0" : "rounded-l-md",
                                  clipR ? "rounded-r-none border-r-0" : "rounded-r-md",
                                  selected && "ring-2 ring-brass-500 ring-offset-1 ring-offset-ivory-50",
                                )}
                                style={{ left, width }}
                              >
                                <st.Icon className="size-3.5 shrink-0" aria-hidden />
                                {b.vip && <Crown className="size-3 shrink-0 text-brass-500" aria-label="VIP" />}
                                <span className="min-w-0 truncate">{b.guest}</span>
                                {width > 170 && <span className="ml-auto shrink-0 text-[10px] font-semibold uppercase tracking-wide opacity-80">{st.label}</span>}
                                {b.balance > 0 && (
                                  <span className={cn("flex shrink-0 items-center rounded-sm px-1 text-[10px] font-semibold", b.status === "CHECKED_IN" ? "bg-white/90 text-dirty" : "bg-dirty-bg text-dirty", width <= 170 && "ml-auto")} title={`${formatMoney(b.balance)} due`}>
                                    <IndianRupee className="size-2.5" aria-hidden />due
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <DayList data={data} day={listDay} setDay={setListDay} onOpen={openBooking} onDraft={openDraft} />
      )}

      <footer className="no-print hidden flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-ivory-50 px-5 py-1.5 text-[11px] text-ink-500 md:flex">
        {(["TENTATIVE", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] as const).map((s) => <ResStatus key={s} status={s} className="py-0 text-[11px]" />)}
        <RoomState status="MAINTENANCE" className="py-0 text-[11px]" />
        <span className="flex items-center gap-1"><span className="h-3 w-px bg-brass-500" aria-hidden /> Today</span>
        <span className="ml-auto flex items-center gap-1"><Keyboard className="size-3.5" aria-hidden /> Arrows move · Enter opens · N new booking · Esc closes panel</span>
      </footer>

      <Dialog open={!!panel} onOpenChange={(o) => !o && closePanel()} modal={false}>
        {panel?.mode === "view" && <ReservationPanel id={panel.id} onClose={closePanel} />}
        {panel?.mode === "draft" && (
          <DraftPanel
            types={data.types}
            rooms={data.rooms}
            roomId={panel.roomId}
            checkIn={panel.checkIn}
            today={data.today}
            onClose={closePanel}
            onCreated={(id) => { setPanel({ mode: "view", id }); syncUrl(id); }}
          />
        )}
      </Dialog>
    </div>
  );
}

function DayList({ data, day, setDay, onOpen, onDraft }: { data: BoardData; day: ISODate; setDay: (d: ISODate) => void; onOpen: (id: string, el?: HTMLElement | null) => void; onDraft: (roomId: string | null, d: ISODate, el?: HTMLElement | null) => void }) {
  const inRange = day >= data.start && day < addDays(data.start, data.days);
  const router = useRouter();
  const go = (d: ISODate) => {
    setDay(d);
    if (d < data.start || d >= addDays(data.start, data.days)) router.push(`/board?start=${addDays(d, -2)}&days=${data.days}`, { scroll: false });
  };
  const floors = new Map<number, BoardData["rooms"]>();
  for (const r of data.rooms) floors.set(r.floor, [...(floors.get(r.floor) ?? []), r]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-ivory-100 px-4 py-2">
        <Button size="icon" variant="ghost" aria-label="Previous day" onClick={() => go(addDays(day, -1))}><ChevronLeft /></Button>
        <div className="text-center">
          <div className="font-serif text-lg">{fmtDate(day, "long")}</div>
          {day === data.today && <div className="text-[11px] font-medium uppercase tracking-wider text-brass-700">Today</div>}
        </div>
        <Button size="icon" variant="ghost" aria-label="Next day" onClick={() => go(addDays(day, 1))}><ChevronRight /></Button>
      </div>
      {!inRange ? (
        <p className="p-6 text-center text-sm text-ink-500">Loading…</p>
      ) : (
        [...floors.entries()].map(([floor, rooms]) => (
          <section key={floor} aria-label={`Floor ${floor}`}>
            <h2 className="sticky top-[57px] z-[5] border-b border-line bg-ivory-200 px-4 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-500">{floor === 0 ? "Ground floor" : `Floor ${floor}`}</h2>
            <ul>
              {rooms.map((room) => {
                const stay = data.bookings.find((b) => b.roomId === room.id && b.checkIn <= day && day < b.checkOut && b.status !== "CHECKED_OUT") ?? data.bookings.find((b) => b.roomId === room.id && b.checkIn <= day && day < b.checkOut);
                const departing = data.bookings.find((b) => b.roomId === room.id && b.checkOut === day && b.status === "CHECKED_IN");
                const blk = data.blocks.find((b) => b.roomId === room.id && b.start <= day && day < b.end);
                const hk = blk ? "MAINTENANCE" : room.hk;
                return (
                  <li key={room.id} className="border-b border-line">
                    <button
                      className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left hover:bg-ivory-200 disabled:opacity-80"
                      disabled={!!blk && !stay}
                      onClick={(e) => (stay ? onOpen(stay.id, e.currentTarget) : departing ? onOpen(departing.id, e.currentTarget) : onDraft(room.id, day, e.currentTarget))}
                    >
                      <span className="tnum w-12 text-lg font-semibold">{room.number}</span>
                      <span className="min-w-0 flex-1">
                        {stay ? (
                          <>
                            <span className="block truncate font-medium">{stay.guest}</span>
                            <span className="text-xs text-ink-500">{stay.checkIn === day ? "Arrives" : "Stay"} · until {fmtDate(stay.checkOut)}{departing ? ` · ${departing.guest} departs` : ""}</span>
                          </>
                        ) : blk ? (
                          <span className="text-sm text-maint">Out of order · {blk.reason}</span>
                        ) : (
                          <span className="text-sm text-ink-500">{departing ? `${departing.guest} departs today · ` : ""}Vacant · {room.typeName}</span>
                        )}
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        {stay && <ResStatus status={stay.status} />}
                        <RoomState status={hk} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
