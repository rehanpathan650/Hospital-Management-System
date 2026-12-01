"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, ArrowRight, ArrowRightLeft, BedDouble, CheckCircle2, ClipboardList, LayoutGrid, List, LogOut, SprayCan, UserPlus, X, Ban, Bookmark, FileText } from "lucide-react";
import type { BedStatus, Role } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/form";
import { Drawer } from "@/components/ui/drawer";
import { motion } from "framer-motion";
import { ConfirmBadge, useConfirmations, useMotionPresets } from "@/components/motion";
import { BED, Chip } from "@/components/status";
import { useAction } from "@/components/use-action";
import { admitAction, bedStatusAction, completeTaskAction, dischargeAction, transferAction } from "@/app/actions";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { PatientPicker, type PatientHit } from "@/components/opd/pickers";

type Occupant = { admissionId: string; since: string; admittedAt: string; name: string; mrn: string; patientId: string; age: number | null; sex: string | null; doctor: string | null; reason: string | null; allergies: string[] };
type Bed = { id: string; label: string; status: BedStatus; statusNote: string | null; statusAt: string; occupant: Occupant | null };
export type WardData = {
  timezone: string; role: Role;
  caps: { detail: boolean; admit: boolean; transfer: boolean; discharge: boolean; bedStatus: boolean; register: boolean; chart: boolean };
  wards: { id: string; code: string; name: string; floor: number; dailyRate: number; rooms: { id: string; number: string; beds: Bed[] }[] }[];
  tasks: { id: string; kind: string; detail: string; createdAt: string; bed: string | null; patient: string | null }[];
  doctors: { id: string; name: string; department: string }[];
};
type DrawerState = null | { kind: "bed"; id: string } | { kind: "admit"; bedId?: string };

const STATUSES: BedStatus[] = ["AVAILABLE", "RESERVED", "OCCUPIED", "CLEANING", "OUT_OF_SERVICE"];

export function WardBoard({ data, initialStatus, initialWard }: { data: WardData; initialStatus: string; initialWard: string }) {
  const [status, setStatus] = React.useState(initialStatus);
  const [ward, setWard] = React.useState(initialWard);
  const [view, setView] = React.useState<"grid" | "list">("grid");
  const [drawer, setDrawer] = React.useState<DrawerState>(null);
  const { confirmed, confirm } = useConfirmations(2600);
  const m = useMotionPresets();
  React.useEffect(() => { if (window.matchMedia("(max-width: 767px)").matches) setView("list"); }, []);
  React.useEffect(() => {
    const url = new URL(window.location.href);
    if (status) url.searchParams.set("status", status); else url.searchParams.delete("status");
    if (ward) url.searchParams.set("ward", ward); else url.searchParams.delete("ward");
    window.history.replaceState(null, "", url.toString());
  }, [status, ward]);

  const allBeds = data.wards.flatMap((w) => w.rooms.flatMap((r) => r.beds.map((b) => ({ ...b, ward: w, room: r }))));
  const count = (s: BedStatus) => allBeds.filter((b) => b.status === s).length;
  const selected = drawer?.kind === "bed" ? allBeds.find((b) => b.id === drawer.id) ?? null : null;
  const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: data.timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const openBed = (id: string, el: HTMLElement) => {
    document.querySelectorAll("[data-return-focus]").forEach((n) => n.removeAttribute("data-return-focus"));
    el.setAttribute("data-return-focus", "true");
    setDrawer({ kind: "bed", id });
  };
  const wards = data.wards.filter((w) => !ward || w.id === ward);

  return (
    <div className="flex min-h-0 flex-1 flex-col xl:h-dvh xl:flex-none">
      <header className="border-b border-line bg-paper-50 px-4 pt-5 md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <div className="mb-1 text-sm font-semibold text-teal-700">Inpatient</div>
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.015em]">Ward board <span className="tnum text-lg font-semibold text-ink-500">{count("OCCUPIED")} of {allBeds.length} beds occupied</span></h1>
          </div>
          {data.caps.admit && <Button variant="primary" onClick={() => setDrawer({ kind: "admit" })}><UserPlus /> Admit patient</Button>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 pb-3">
          <div className="-mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 pb-1 scrollbar-thin sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0 sm:pb-0" role="group" aria-label="Filter by bed status">
            <button aria-pressed={!status} onClick={() => setStatus("")} className={cn("h-9 shrink-0 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold", !status ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-paper-50 hover:bg-paper-200")}>All beds <span className="tnum">{allBeds.length}</span></button>
            {STATUSES.map((s) => {
              const S = BED[s];
              return <button key={s} aria-pressed={status === s} onClick={() => setStatus(status === s ? "" : s)} className={cn("inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold", status === s ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-paper-50 hover:bg-paper-200")}><span className={cn("grid size-5 place-items-center rounded", SWATCH[s])}><S.Icon className="size-3.5" aria-hidden /></span>{S.label} <span className="tnum">{count(s)}</span></button>;
            })}
          </div>
          <Select aria-label="Ward" className="h-9 w-48" value={ward} onChange={(e) => setWard(e.target.value)}><option value="">All wards</option>{data.wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Select>
          <div className="ml-auto flex rounded-md border border-line-strong p-0.5" role="group" aria-label="View">
            <button aria-pressed={view === "grid"} onClick={() => setView("grid")} className={cn("flex items-center gap-1 rounded px-2 py-1 text-xs font-medium", view === "grid" ? "bg-navy-900 text-white" : "hover:bg-paper-200")}><LayoutGrid className="size-3.5" aria-hidden />Board</button>
            <button aria-pressed={view === "list"} onClick={() => setView("list")} className={cn("flex items-center gap-1 rounded px-2 py-1 text-xs font-medium", view === "list" ? "bg-navy-900 text-white" : "hover:bg-paper-200")}><List className="size-3.5" aria-hidden />List</button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="relative px-4 py-4 scrollbar-thin md:px-6 xl:min-h-0 xl:overflow-y-auto" data-board-keep-open>
          {wards.map((w) => (
            <section key={w.id} aria-labelledby={`w-${w.id}`} className="mb-6">
              <WardHeading id={`w-${w.id}`} ward={w} />
              {view === "grid" ? (
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {w.rooms.map((r) => {
                    const beds = r.beds.filter((b) => !status || b.status === status);
                    if (!beds.length) return null;
                    return (
                      <div key={r.id} className="min-w-0 rounded-xl border border-line bg-paper-100 p-2.5">
                        <div className="mb-2 flex items-baseline justify-between px-1"><span className="text-sm font-bold">Room <span className="token-face tnum">{r.number}</span></span><span className="tnum text-xs text-ink-500">{r.beds.filter((b) => b.status === "OCCUPIED").length}/{r.beds.length} occupied</span></div>
                        <ul className="grid grid-cols-2 gap-2">
                          {beds.map((b) => (
                            <li key={b.id} className="relative min-w-0">
                              {confirmed[b.id] && <motion.span aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-lg" {...m.highlight} />}
                              <BedTile b={b} selected={selected?.id === b.id} onOpen={openBed} />
                              {confirmed[b.id] && <ConfirmBadge show label={confirmed[b.id]} className="absolute -top-2 right-2 z-20" />}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <ul className="divide-y divide-line rounded-lg border border-line bg-paper-50">
                  {w.rooms.flatMap((r) => r.beds.filter((b) => !status || b.status === status).map((b) => (
                    <li key={b.id} className="relative">
                      {confirmed[b.id] && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-md" {...m.highlight} />}
                      <button onClick={(e) => openBed(b.id, e.currentTarget)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-paper-200">
                        <span className={cn("grid size-6 shrink-0 place-items-center rounded", SWATCH[b.status])} aria-hidden>{React.createElement(BED[b.status].Icon, { className: "size-3.5" })}</span><span className="token-face tnum w-[5.5rem] shrink-0 whitespace-nowrap text-[17px]">{b.label}</span>
                        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{b.occupant ? b.occupant.name : <span className="text-ink-500">{b.statusNote ?? "—"}</span>}</span>
                        {confirmed[b.id] ? <ConfirmBadge show label={confirmed[b.id]} /> : <Chip s={BED[b.status]} />}
                      </button>
                    </li>
                  )))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <aside aria-labelledby="tasks-h" className="border-t border-line bg-paper-50 px-4 py-4 xl:overflow-y-auto xl:border-l xl:border-t-0">
          <h2 id="tasks-h" className="mb-2 flex items-center gap-2 font-semibold"><ClipboardList className="size-4 text-teal-600" aria-hidden />Pending handoffs <span className="tnum rounded-full bg-paper-200 px-2 text-xs">{data.tasks.length}</span></h2>
          {data.tasks.length === 0 ? <p className="text-sm text-ink-500">Nothing pending.</p> : (
            <ul className="space-y-2">{data.tasks.map((t) => <TaskItem key={t.id} t={t} fmt={fmt} canDo={data.caps.bedStatus} />)}</ul>
          )}
        </aside>
      </div>

      <Drawer open={!!drawer} onClose={() => setDrawer(null)} label={drawer?.kind === "admit" ? "Admit patient" : selected ? `Bed ${selected.label}` : "Bed"} contentKey={drawer?.kind === "bed" ? drawer.id : drawer?.kind ?? "none"}>
        {drawer?.kind === "bed" && selected && <BedDrawer b={selected} data={data} fmt={fmt} onClose={() => setDrawer(null)} onAdmit={() => setDrawer({ kind: "admit", bedId: selected.id })} onConfirmed={confirm} />}
        {drawer?.kind === "admit" && <AdmitDrawer data={data} bedId={drawer.bedId} onClose={() => setDrawer(null)} onDone={(bedId) => { confirm(bedId, "Admitted"); setDrawer({ kind: "bed", id: bedId }); }} />}
      </Drawer>
    </div>
  );
}

function TaskItem({ t, fmt, canDo }: { t: WardData["tasks"][number]; fmt: Intl.DateTimeFormat; canDo: boolean }) {
  const { exec, pending } = useAction();
  const cleaning = t.kind === "Clean bed";
  return (
    <li className={cn("animate-fade-in rounded-md border px-3 py-2 text-sm", cleaning ? "border-warn/40 bg-warn-bg/50" : "border-line")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><div className="font-medium">{cleaning && <SprayCan className="mr-1 inline size-3.5 text-warn" aria-hidden />}{t.kind}{t.bed ? ` · ${t.bed}` : ""}</div>{t.patient && <div className="truncate text-xs text-ink-500">{t.patient}</div>}<div className="text-xs text-ink-500">{t.detail}</div><div className="tnum text-xs text-ink-400">{fmt.format(new Date(t.createdAt))}</div></div>
        {canDo && <Button size="sm" variant={cleaning ? "primary" : "secondary"} loading={pending} onClick={() => exec(() => completeTaskAction(t.id))}>{cleaning ? "Bed clean" : "Done"}</Button>}
      </div>
    </li>
  );
}

function BedDrawer({ b, data, fmt, onClose, onAdmit, onConfirmed }: { b: Bed & { ward: WardData["wards"][number]; room: { number: string } }; data: WardData; fmt: Intl.DateTimeFormat; onClose: () => void; onAdmit: () => void; onConfirmed: (bedId: string, label: string) => void }) {
  const [mode, setMode] = React.useState<null | "transfer" | "discharge" | "oos" | "reserve">(null);
  const { exec, pending, error } = useAction();
  const S = BED[b.status];
  const o = b.occupant;
  const days = o ? Math.max(1, Math.ceil((Date.now() - new Date(o.admittedAt).getTime()) / 86400000)) : 0;
  React.useEffect(() => setMode(null), [b.id]);
  return (
    <>
      <div className="flex items-start gap-3 border-b border-line px-4 pb-3 pt-3 md:px-5 md:pt-4">
        <Button size="icon" variant="ghost" className="-ml-1 md:hidden" onClick={onClose} aria-label="Back to ward board"><ArrowLeft /></Button>
        <span className={cn("tnum grid h-12 min-w-14 place-items-center rounded-lg border-2 px-2 text-lg font-bold", S.tile)}>{b.label}</span>
        <div className="min-w-0 flex-1">
          <h2 id="bed-title" className="text-lg font-semibold">{b.ward.name} · Room {b.room.number}</h2>
          <div className="mt-1 flex items-center gap-2"><Chip s={S} /><span className="tnum text-xs text-ink-500">since {fmt.format(new Date(b.statusAt))}</span></div>
        </div>
        <Button size="icon" variant="ghost" className="hidden md:inline-flex" onClick={onClose} aria-label="Close (Esc)"><X /></Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 scrollbar-thin md:px-5">
        {o ? (
          <section aria-label="Patient" className="rounded-lg border border-line p-3">
            <div className="break-words text-base font-semibold">{o.name}</div>
            <div className="tnum text-sm text-ink-500">{o.mrn}{o.age !== null ? ` · ${o.age}y ${o.sex?.toLowerCase()}` : ""}</div>
            {data.caps.detail && (
              <dl className="mt-2 grid grid-cols-[90px_1fr] gap-y-1 text-sm">
                <dt className="text-ink-500">Doctor</dt><dd>{o.doctor}</dd>
                <dt className="text-ink-500">Admitted</dt><dd className="tnum">{fmt.format(new Date(o.admittedAt))} · day {days}</dd>
                <dt className="text-ink-500">Reason</dt><dd>{o.reason}</dd>
                {o.allergies.length > 0 && <><dt className="text-ink-500">Allergies</dt><dd className="font-semibold text-alert">{o.allergies.join(", ")}</dd></>}
              </dl>
            )}
            {data.caps.chart && <Button size="sm" className="mt-3" asChild><Link href={`/patients/${o.patientId}`}><FileText /> Open chart</Link></Button>}
          </section>
        ) : b.statusNote ? <p className="text-sm text-ink-700">{b.statusNote}</p> : null}

        <div className="mt-4 flex flex-col gap-2">
          {b.status === "CLEANING" && data.caps.bedStatus && <Button variant="primary" size="lg" loading={pending} onClick={() => exec(() => bedStatusAction(b.id, "AVAILABLE"), { onSuccess: () => onConfirmed(b.id, "Ready") })}><CheckCircle2 /> Mark cleaned & ready</Button>}
          {(b.status === "AVAILABLE" || b.status === "RESERVED") && data.caps.admit && <Button variant="primary" size="lg" onClick={onAdmit}><UserPlus /> Admit to this bed</Button>}
          {o && (
            <div className="flex flex-wrap gap-2">
              {data.caps.transfer && <Button onClick={() => setMode("transfer")}><ArrowRightLeft /> Transfer</Button>}
              {data.caps.discharge && <Button onClick={() => setMode("discharge")}><LogOut /> Discharge</Button>}
            </div>
          )}
          {data.caps.bedStatus && !o && (
            <div className="flex flex-wrap gap-2">
              {b.status !== "OUT_OF_SERVICE" && b.status !== "CLEANING" && <Button size="sm" variant="ghost" onClick={() => setMode("oos")}><Ban /> Out of service</Button>}
              {b.status === "AVAILABLE" && <Button size="sm" variant="ghost" onClick={() => setMode("reserve")}><Bookmark /> Reserve</Button>}
              {(b.status === "OUT_OF_SERVICE" || b.status === "RESERVED") && <Button size="sm" loading={pending} onClick={() => exec(() => bedStatusAction(b.id, "AVAILABLE"))}><BedDouble /> Make available</Button>}
            </div>
          )}
          <FormError message={error} />
        </div>
        {mode === "transfer" && o && <TransferForm admissionId={o.admissionId} data={data} fromBed={b.id} onCancel={() => setMode(null)} onDone={(to) => { setMode(null); onConfirmed(to, "Moved here"); onConfirmed(b.id, "Sent to cleaning"); }} />}
        {mode === "discharge" && o && <DischargeForm admissionId={o.admissionId} onDone={() => { setMode(null); onConfirmed(b.id, "Discharged"); }} />}
        {(mode === "oos" || mode === "reserve") && <NoteStatusForm bedId={b.id} status={mode === "oos" ? "OUT_OF_SERVICE" : "RESERVED"} onDone={() => setMode(null)} />}
      </div>
    </>
  );
}

function BedSelect({ data, value, onChange, exclude }: { data: WardData; value: string; onChange: (v: string) => void; exclude?: string }) {
  const options = data.wards.flatMap((w) => w.rooms.flatMap((r) => r.beds.filter((b) => b.id !== exclude).map((b) => ({ b, w }))));
  return (
    <Select aria-label="Bed" required value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose a bed…</option>
      {data.wards.map((w) => (
        <optgroup key={w.id} label={`${w.name} (${formatMoney(w.dailyRate)}/day)`}>
          {options.filter((o) => o.w.id === w.id).map(({ b }) => <option key={b.id} value={b.id} disabled={b.status !== "AVAILABLE" && b.status !== "RESERVED"}>{b.label} — {BED[b.status].label}</option>)}
        </optgroup>
      ))}
    </Select>
  );
}

function TransferForm({ admissionId, data, fromBed, onDone, onCancel }: { admissionId: string; data: WardData; fromBed: string; onDone: (toBedId: string) => void; onCancel: () => void }) {
  const { exec, pending, error } = useAction();
  const [bedId, setBedId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [requestKey] = React.useState(() => crypto.randomUUID());
  return (
    <form className="mt-4 flex flex-col gap-3 rounded-lg border border-line p-3" onSubmit={(e) => { e.preventDefault(); exec(() => transferAction(admissionId, { bedId, reason, requestKey }), { onSuccess: () => onDone(bedId) }); }}>
      <h3 className="text-sm font-semibold">Transfer to another bed</h3>
      {/* Source and destination side by side so the move is unambiguous before confirming. */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2" aria-live="polite">
        <BedSummary title="From" info={bedInfo(data, fromBed)} />
        <ArrowRight className="size-4 self-center text-ink-400" aria-label="to" />
        <BedSummary title="To" info={bedId ? bedInfo(data, bedId) : null} />
      </div>
      <Field label="New bed"><BedSelect data={data} value={bedId} onChange={setBedId} exclude={fromBed} /></Field>
      <Field label="Reason" htmlFor="tr-r"><Input id="tr-r" required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Step-down from HDU" /></Field>
      <p className="text-xs text-ink-500">The current bed is billed and sent for cleaning.</p>
      <FormError message={error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => onCancel()}>Back</Button><Button type="submit" variant="primary" loading={pending} disabled={!bedId}>Transfer</Button></div>
    </form>
  );
}

function bedInfo(data: WardData, id: string) {
  for (const w of data.wards) for (const r of w.rooms) for (const b of r.beds) if (b.id === id) return { label: b.label, ward: w.name, room: r.number, rate: w.dailyRate };
  return null;
}

function BedSummary({ title, info }: { title: string; info: ReturnType<typeof bedInfo> }) {
  return (
    <div className={cn("min-w-0 rounded-md border px-2.5 py-2", info ? "border-line bg-paper-50" : "border-dashed border-line-strong")}>
      <p className="text-xs font-semibold text-ink-500">{title}</p>
      {info ? (
        <>
          <p className="tnum font-semibold">{info.label}</p>
          <p className="truncate text-xs text-ink-500" title={`${info.ward} · Room ${info.room}`}>{info.ward} · Room {info.room}</p>
        </>
      ) : <p className="text-sm text-ink-500">Choose a bed</p>}
    </div>
  );
}

function DischargeForm({ admissionId, onDone }: { admissionId: string; onDone: () => void }) {
  const { exec, pending, error } = useAction();
  const [summary, setSummary] = React.useState("");
  return (
    <form className="mt-4 flex flex-col gap-3 rounded-lg border border-line p-3" onSubmit={(e) => { e.preventDefault(); exec(() => dischargeAction(admissionId, { summary }), { onSuccess: onDone }); }}>
      <h3 className="text-sm font-semibold">Discharge</h3>
      <Field label="Discharge summary" htmlFor="dc-s"><Textarea id="dc-s" required rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
      <p className="text-xs text-ink-500">Bed days are billed, the bed is sent for cleaning, and open handoffs close.</p>
      <FormError message={error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onDone}>Back</Button><Button type="submit" variant="primary" loading={pending}>Record discharge</Button></div>
    </form>
  );
}

function NoteStatusForm({ bedId, status, onDone }: { bedId: string; status: "OUT_OF_SERVICE" | "RESERVED"; onDone: () => void }) {
  const { exec, pending, error } = useAction();
  const [note, setNote] = React.useState("");
  return (
    <form className="mt-4 flex flex-col gap-3 rounded-lg border border-line p-3" onSubmit={(e) => { e.preventDefault(); exec(() => bedStatusAction(bedId, status, note), { onSuccess: onDone }); }}>
      <Field label={status === "RESERVED" ? "Reserved for" : "Reason"} htmlFor="bs-n"><Input id="bs-n" required value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <FormError message={error} />
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onDone}>Back</Button><Button type="submit" variant="primary" loading={pending}>{status === "RESERVED" ? "Reserve bed" : "Take out of service"}</Button></div>
    </form>
  );
}

function AdmitDrawer({ data, bedId: initialBed, onClose, onDone }: { data: WardData; bedId?: string; onClose: () => void; onDone: (bedId: string) => void }) {
  const { exec, pending, error } = useAction();
  const [patient, setPatient] = React.useState<PatientHit | null>(null);
  const [doctorId, setDoctorId] = React.useState("");
  const [bedId, setBedId] = React.useState(initialBed ?? "");
  const [reason, setReason] = React.useState("");
  const [requestKey] = React.useState(() => crypto.randomUUID());
  return (
    <>
      <div className="flex items-start gap-2 border-b border-line px-4 pb-3 pt-3 md:px-5 md:pt-4">
        <Button size="icon" variant="ghost" className="-ml-1 md:hidden" onClick={onClose} aria-label="Back to ward board"><ArrowLeft /></Button>
        <div className="min-w-0 flex-1"><div className="text-xs font-medium text-teal-700">Inpatient admission</div><h2 id="adm-title" className="text-lg font-semibold">Admit patient</h2></div>
        <Button size="icon" variant="ghost" className="hidden md:inline-flex" onClick={onClose} aria-label="Close (Esc)"><X /></Button>
      </div>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (patient) exec(() => admitAction({ patientId: patient.id, doctorId, bedId, reason, requestKey }), { onSuccess: () => onDone(bedId) }); }}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          <Field label="Patient"><PatientPicker value={patient} onChange={setPatient} canRegister={data.caps.register} autoFocus /></Field>
          <Field label="Admitting doctor" htmlFor="adm-doc"><Select id="adm-doc" required value={doctorId} onChange={(e) => setDoctorId(e.target.value)}><option value="">Choose…</option>{data.doctors.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.department}</option>)}</Select></Field>
          <Field label="Bed"><BedSelect data={data} value={bedId} onChange={setBedId} /></Field>
          <Field label="Reason for admission" htmlFor="adm-r"><Textarea id="adm-r" required value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <FormError message={error} />
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-5 py-3"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending} disabled={!patient || !doctorId || !bedId}>Admit & allocate bed</Button></div>
      </form>
    </>
  );
}

/** Tile fills: occupied is the normal state (calm), free beds read as ready, attention states are tinted. */
const SWATCH: Record<BedStatus, string> = {
  AVAILABLE: "bg-ok text-white",
  RESERVED: "bg-info text-white",
  OCCUPIED: "bg-navy-900 text-white",
  CLEANING: "bg-warn text-white",
  OUT_OF_SERVICE: "hatch text-ink-700",
};
const TILE: Record<BedStatus, string> = {
  AVAILABLE: "border-dashed border-ok/50 bg-transparent",
  RESERVED: "border-dashed border-info/60 bg-info-bg",
  OCCUPIED: "border-line-strong bg-white shadow-[inset_4px_0_0_var(--color-navy-900),0_1px_2px_rgba(15,31,54,0.08)]",
  CLEANING: "border-warn/40 bg-warn-bg",
  OUT_OF_SERVICE: "hatch border-line-strong",
};

function BedTile({ b, selected, onOpen }: { b: Bed; selected: boolean; onOpen: (id: string, el: HTMLElement) => void }) {
  const S = BED[b.status];
  const o = b.occupant;
  const day = o ? Math.max(1, Math.floor((Date.now() - new Date(o.admittedAt).getTime()) / 86_400_000) + 1) : null;
  const short = b.label.includes("-") ? b.label.split("-").slice(1).join("-") : b.label;
  return (
    <button
      onClick={(e) => onOpen(b.id, e.currentTarget)}
      title={`Bed ${b.label}, ${S.label}${o ? `, ${o.name}` : ""}`}
      aria-label={`Bed ${b.label}, ${S.label}${o ? `, ${o.name}, day ${day}` : ""}${o?.allergies.length ? ", has allergies" : ""}`}
      className={cn("flex h-full min-h-[104px] w-full flex-col gap-1 rounded-lg border p-2.5 pl-3 text-left transition-[border-color,box-shadow] hover:border-ink-400", TILE[b.status], selected && "ring-2 ring-teal-500 ring-offset-2")}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="token-face tnum text-[19px] leading-none">{short}</span>
        <span className="flex items-center gap-1">
          {o?.allergies.length ? <span className="grid size-5 place-items-center rounded bg-alert text-white" aria-hidden><AlertTriangle className="size-3.5" /></span> : null}
          <span className={cn("grid size-5 place-items-center rounded", SWATCH[b.status])} aria-hidden><S.Icon className="size-3.5" /></span>
        </span>
      </span>
      {o ? (
        <>
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{o.name}</span>
          <span className="mt-auto truncate text-xs text-ink-500"><span className="tnum font-semibold text-ink-700">Day {day}</span>{o.doctor ? `, ${o.doctor}` : ""}</span>
        </>
      ) : (
        <>
          <span className={cn("text-sm font-semibold", b.status === "AVAILABLE" && "text-ok")}>{b.status === "AVAILABLE" ? "Free" : S.label}</span>
          {b.statusNote && <span className="mt-auto line-clamp-2 text-xs text-ink-700">{b.statusNote}</span>}
        </>
      )}
    </button>
  );
}

function WardHeading({ id, ward }: { id: string; ward: WardData["wards"][number] }) {
  const beds = ward.rooms.flatMap((r) => r.beds);
  const n = (st: BedStatus) => beds.filter((b) => b.status === st).length;
  const order: BedStatus[] = ["OCCUPIED", "RESERVED", "CLEANING", "OUT_OF_SERVICE", "AVAILABLE"];
  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={id} className="text-lg font-bold">{ward.name}</h2>
        <span className="text-sm text-ink-500">Floor {ward.floor}, {formatMoney(ward.dailyRate)} a day</span>
        <span className="tnum ml-auto text-sm"><b>{n("AVAILABLE")}</b> free of {beds.length}</span>
      </div>
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-paper-300" role="img" aria-label={order.filter((st) => n(st)).map((st) => `${n(st)} ${BED[st].label.toLowerCase()}`).join(", ")}>
        {order.map((st) => n(st) ? <span key={st} className={cn("h-full", SWATCH[st])} style={{ width: `${(n(st) / beds.length) * 100}%` }} /> : null)}
      </div>
    </div>
  );
}
