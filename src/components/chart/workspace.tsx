"use client";

import * as React from "react";
import { AlertTriangle, BedDouble, CheckCircle2, ChevronRight, Clock, FilePen, FlaskConical, HeartPulse, History, Lock, PanelRightClose, PanelRightOpen, Pill, Plus, ShieldCheck, Stethoscope, Trash2 } from "lucide-react";
import type { EncounterStatus, EncounterType, LabStatus, NoteStatus, PrescriptionStatus, Role } from "@prisma/client";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useMotionPresets } from "@/components/motion";
import { useUnsavedChanges } from "@/components/unsaved";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/form";
import { Chip, LAB, NOTE, RX } from "@/components/status";
import { useAction } from "@/components/use-action";
import { amendNoteAction, completeEncounterAction, orderLabAction, prescribeAction, saveNoteAction, signNoteAction, vitalsAction, cancelRxAction } from "@/app/actions";
import { addDays, fmtDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type NoteContent = { complaint: string; history: string; examination: string; diagnosis: string; plan: string };
type Note = NoteContent & { status: NoteStatus; version: number; signedAt: string | null; signedBy: string; updatedAt: string; amendments: { id: string; reason: string; by: string; at: string; previous: Record<string, string | number> }[] };
type Lab = { id: string; test: string; code: string; status: LabStatus; priority: string; orderedAt: string; value: string | null; unit: string; refRange: string; flag: string | null; note: string | null; verifiedAt: string | null; verifiedBy: string | null; collectedAt: string | null };
type Rx = { id: string; status: PrescriptionStatus; authorizedAt: string | null; items: { id: string; drug: string; dose: string; frequency: string; durationDays: number; quantity: number; instructions: string }[] };
type Enc = { id: string; type: EncounterType; status: EncounterStatus; startedAt: string; closedAt: string | null; doctorId: string; doctor: string; department: string; token: number | null; reason: string; followUpDate: string | null; followUpNotes: string; note: Note | null; prescriptions: Rx[]; labs: Lab[] };
type V = { id: string; at: string; by: string; encounterId: string | null; tempDeciC: number | null; pulse: number | null; bpSystolic: number | null; bpDiastolic: number | null; respRate: number | null; spo2: number | null; weightG: number | null; heightCm: number | null };

export type ChartData = {
  today: string; timezone: string; role: Role; canNotes: boolean; canWriteNotes: boolean; canVitals: boolean; canPrescribe: boolean; canOrderLab: boolean; myDoctorId: string | null;
  patient: { id: string; mrn: string; name: string; dob: string; age: number; sex: string; phone: string; bloodGroup: string | null; allergies: string[]; allergiesReviewed: boolean };
  admission: { id: string; admittedAt: string; bed: string | null; reason: string } | null;
  currentEncounterId: string | null;
  encounters: Enc[];
  vitals: V[];
  drugs: { id: string; label: string; stock: number }[];
  tests: { id: string; name: string; code: string; sampleType: string; price: number }[];
};

const SECTIONS = [
  { id: "encounter", label: "Encounter", Icon: Stethoscope },
  { id: "vitals", label: "Vitals", Icon: HeartPulse },
  { id: "note", label: "Clinical note", Icon: FilePen },
  { id: "rx", label: "Prescriptions", Icon: Pill },
  { id: "results", label: "Orders & results", Icon: FlaskConical },
  { id: "history", label: "Encounter history", Icon: History },
];

export function ChartWorkspace({ data }: { data: ChartData }) {
  const enc = data.encounters.find((e) => e.id === data.currentEncounterId) ?? null;
  const past = data.encounters.filter((e) => e.id !== enc?.id);
  const [compareId, setCompareId] = React.useState<string | null>(past.find((e) => e.note?.status === "SIGNED")?.id ?? null);
  const [compareOpen, setCompareOpen] = React.useState(false);
  // Side-by-side on wide screens; on narrower screens the reviewer is an overlay the clinician opens on demand.
  React.useEffect(() => { if (window.matchMedia("(min-width: 1280px)").matches) setCompareOpen(true); }, []);
  const compare = past.find((e) => e.id === compareId) ?? null;
  const m = useMotionPresets();
  type Tab = (typeof SECTIONS)[number]["id"];
  const [tab, setTab] = React.useState<Tab>(() =>
    enc && enc.status === "OPEN" && data.canWriteNotes && enc.doctorId === data.myDoctorId ? "note"
    : enc && enc.status === "OPEN" && data.canVitals && !data.canWriteNotes ? "vitals"
    : "encounter");
  // Deep links (#vitals, #results…) choose the subsection; otherwise the treating doctor lands on the note.
  React.useEffect(() => {
    const h = window.location.hash.slice(1);
    if (SECTIONS.some((s) => s.id === h)) setTab(h as Tab);
  }, []);
  const selectTab = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${t}`);
  };
  const allLabs = data.encounters.flatMap((e) => e.labs);
  const flagged = allLabs.filter((l) => l.status === "VERIFIED" && l.flag);
  const counts: Partial<Record<string, { text: string; alert?: boolean }>> = {
    vitals: data.vitals.length ? { text: String(data.vitals.length) } : undefined,
    note: enc?.note ? { text: enc.note.status === "SIGNED" ? "Signed" : "Draft" } : undefined,
    rx: enc?.prescriptions.length ? { text: String(enc.prescriptions.length) } : undefined,
    results: allLabs.length ? { text: String(flagged.length || allLabs.length), alert: flagged.length > 0 } : undefined,
    history: past.length ? { text: String(past.length) } : undefined,
  };
  const fmt = React.useMemo(() => new Intl.DateTimeFormat("en-IN", { timeZone: data.timezone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }), [data.timezone]);
  const isTreating = !!enc && enc.doctorId === data.myDoctorId;
  const editable = !!enc && enc.status === "OPEN";
  const p = data.patient;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:h-dvh lg:flex-none">
      {/* Patient banner: who, what they react to, and which visit this is. Always visible. */}
      <header className="sticky top-12 z-20 border-b border-line bg-paper-50 md:top-0 lg:static">
        <div className="flex items-start gap-x-6 gap-y-2 px-4 pb-2.5 pt-3 sm:flex-wrap sm:items-end sm:pb-3 sm:pt-4 md:px-8">
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-[22px] font-bold leading-tight tracking-[-0.015em] sm:text-[26px]">{p.name}</h1>
            <dl className="mt-1 hidden flex-wrap gap-x-5 gap-y-1 text-sm sm:flex">
              <div className="flex gap-1.5"><dt className="text-ink-500">MRN</dt><dd className="token-face tnum">{p.mrn}</dd></div>
              <div className="flex gap-1.5"><dt className="text-ink-500">Age</dt><dd className="tnum font-semibold">{p.age} y, {p.sex.toLowerCase()}</dd></div>
              <div className="flex gap-1.5"><dt className="text-ink-500">Born</dt><dd className="tnum">{fmtDate(p.dob, "long")}</dd></div>
              {p.bloodGroup && <div className="flex gap-1.5"><dt className="text-ink-500">Blood</dt><dd className="font-semibold">{p.bloodGroup}</dd></div>}
              {data.admission && <div className="flex items-center gap-1.5"><dt className="sr-only">Admission</dt><dd className="inline-flex items-center gap-1 rounded-md bg-navy-900 px-2 text-xs font-semibold leading-6 text-white"><BedDouble className="size-3.5" aria-hidden />Inpatient, bed {data.admission.bed ?? "not assigned"}</dd></div>}
            </dl>
          </div>
          {past.length > 0 && !compareOpen && <Button size="sm" variant="secondary" className="xl:hidden" aria-label="Previous visit" onClick={() => setCompareOpen(true)}><History /><span className="hidden sm:inline"> Previous visit</span></Button>}
        </div>
        <div aria-label="Allergies" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm md:px-8", p.allergies.length ? "bg-alert text-white" : p.allergiesReviewed ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn")}>
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {p.allergies.length ? (<><span className="font-bold">Allergies</span>{p.allergies.map((x) => <span key={x} className="rounded-md bg-white/15 px-2 font-semibold leading-6">{x}</span>)}</>)
            : p.allergiesReviewed ? <span className="font-semibold">No known allergies</span>
            : <span className="font-semibold">Allergies not recorded. Ask the patient and record them before prescribing.</span>}
        </div>
        {enc ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line px-4 py-2 text-sm md:px-8">
            <span className={cn("inline-flex items-center gap-1.5 font-semibold", enc.status === "OPEN" ? "text-teal-700" : "text-ink-500")}>
              <Stethoscope className="size-4" aria-hidden />{enc.type === "OPD" ? "OPD visit" : "Inpatient stay"}{enc.token ? <span className="token-face tnum ml-1 rounded bg-navy-900 px-1.5 text-white">{enc.token}</span> : null}
              <span className="font-normal text-ink-500">{enc.status === "OPEN" ? "in progress" : "closed"}</span>
            </span>
            <span className="hidden sm:inline"><span className="text-ink-500">Doctor </span>{enc.doctor}</span>
            <span className="tnum hidden sm:inline"><span className="text-ink-500">Started </span>{fmt.format(new Date(enc.startedAt))}</span>
            {enc.reason && <span className="hidden min-w-0 truncate sm:inline"><span className="text-ink-500">Reason </span>{enc.reason}</span>}
          </div>
        ) : <p className="border-t border-line px-4 py-2 text-sm text-ink-500 md:px-8">No open visit. Encounters start when the patient checks in at OPD or is admitted.</p>}
      </header>

      <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-0 lg:grid-cols-[208px_minmax(0,1fr)] lg:overflow-y-auto lg:scrollbar-thin xl:grid-cols-[208px_minmax(0,1fr)_auto]">
        <nav aria-label="Chart sections" className="no-print border-b border-line lg:border-b-0 lg:border-r">
          <ul role="tablist" aria-orientation="vertical" className="relative flex gap-0.5 overflow-x-auto p-2 scrollbar-thin lg:sticky lg:top-0 lg:flex-col lg:p-3"
            onKeyDown={(e) => {
              const i = SECTIONS.findIndex((x) => x.id === tab);
              const next = e.key === "ArrowDown" || e.key === "ArrowRight" ? i + 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? i - 1 : null;
              if (next === null) return;
              e.preventDefault();
              const t = SECTIONS[(next + SECTIONS.length) % SECTIONS.length].id;
              selectTab(t);
              requestAnimationFrame(() => document.getElementById(`tab-${t}`)?.focus());
            }}>
            {SECTIONS.map((s) => (
              <li key={s.id} role="presentation">
                <button
                  id={`tab-${s.id}`}
                  role="tab"
                  aria-selected={tab === s.id}
                  aria-controls="chart-panel"
                  tabIndex={tab === s.id ? 0 : -1}
                  onClick={() => selectTab(s.id)}
                  className={cn("relative flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-[15px]", tab === s.id ? "bg-ink-900 font-medium text-white" : "text-ink-700 hover:bg-paper-200 hover:text-ink-900")}
                >
                  <s.Icon className="size-4" aria-hidden /><span className="flex-1">{s.label}</span>{counts[s.id] ? <span className={cn("tnum rounded-full px-1.5 text-xs font-semibold", tab === s.id ? "bg-white/20" : counts[s.id]!.alert ? "bg-alert text-white" : "bg-paper-200 text-ink-700")}>{counts[s.id]!.text}{counts[s.id]!.alert ? <span className="sr-only"> flagged</span> : null}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="@container min-w-0 px-4 py-5 md:px-8">
          <ContextStrip latest={data.vitals[0] ?? null} flagged={flagged.slice(0, 3)} fmt={fmt} onOpen={selectTab} />
          {/* All sections stay mounted (inactive ones hidden) so unsaved drafts survive switching sections within the encounter.
              Drafts live only in component state: switching patient remounts the workspace and sign-out discards it. */}
          <div id="chart-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {/* ENCOUNTER */}
          <section hidden={tab !== "encounter"} id="encounter" aria-labelledby="h-enc">
            <SectionTitle id="h-enc" Icon={Stethoscope} title="Current encounter" />
            {!enc ? (
              <p className="rounded-lg border border-dashed border-line-strong p-4 text-sm text-ink-500">No open encounter. Encounters start when the patient checks in at OPD or is admitted.</p>
            ) : (
              <div className="rounded-lg border border-line bg-paper-50 p-4">
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  <div><dt className="text-xs text-ink-500">Started</dt><dd className="tnum">{fmt.format(new Date(enc.startedAt))}</dd></div>
                  <div><dt className="text-xs text-ink-500">Doctor</dt><dd>{enc.doctor} · {enc.department}</dd></div>
                  <div><dt className="text-xs text-ink-500">Reason</dt><dd>{enc.reason || "—"}</dd></div>
                </dl>
                {enc.status === "CLOSED" && enc.followUpDate && <p className="mt-2 text-sm">Follow-up {fmtDate(enc.followUpDate, "long")}{enc.followUpNotes ? ` — ${enc.followUpNotes}` : ""}</p>}
                {editable && isTreating && enc.type === "OPD" && <CompleteVisit enc={enc} today={data.today} />}
              </div>
            )}
          </section>

          {/* VITALS */}
          <section hidden={tab !== "vitals"} id="vitals" aria-labelledby="h-vit">
            <SectionTitle id="h-vit" Icon={HeartPulse} title="Vital signs" />
            {editable && data.canVitals && <VitalsForm encounterId={enc!.id} />}
            <VitalsTable vitals={data.vitals} fmt={fmt} />
          </section>

          {/* NOTE */}
          <section hidden={tab !== "note"} id="note" aria-labelledby="h-note">
            <SectionTitle id="h-note" Icon={FilePen} title="Clinical note" />
            {!data.canNotes ? <Restricted /> : !enc ? <p className="text-sm text-ink-500">No open encounter.</p> : (
              <NoteEditor key={enc.id + (enc.note?.version ?? 0) + (enc.note?.status ?? "")} enc={enc} canWrite={data.canWriteNotes && isTreating} fmt={fmt} />
            )}
          </section>

          {/* RX */}
          <section hidden={tab !== "rx"} id="rx" aria-labelledby="h-rx">
            <SectionTitle id="h-rx" Icon={Pill} title="Prescriptions" />
            {enc && enc.prescriptions.length > 0 && <RxList list={enc.prescriptions} canCancel={editable && isTreating} fmt={fmt} />}
            {editable && data.canPrescribe && isTreating ? <RxComposer encounterId={enc!.id} drugs={data.drugs} allergies={p.allergies} /> : enc?.prescriptions.length ? null : <p className="text-sm text-ink-500">No prescriptions for this encounter.</p>}
          </section>

          {/* RESULTS */}
          <section hidden={tab !== "results"} id="results" aria-labelledby="h-res">
            <SectionTitle id="h-res" Icon={FlaskConical} title="Orders & results" />
            {editable && data.canOrderLab && isTreating && <LabOrderForm encounterId={enc!.id} tests={data.tests} />}
            <ResultsTable encounters={data.encounters} fmt={fmt} />
          </section>

          {/* HISTORY */}
          <section hidden={tab !== "history"} id="history" aria-labelledby="h-hist">
            <SectionTitle id="h-hist" Icon={History} title="Encounter history" />
            {past.length === 0 ? <p className="text-sm text-ink-500">No previous encounters.</p> : (
              <ul className="divide-y divide-line rounded-lg border border-line bg-paper-50">
                {past.map((e) => (
                  <li key={e.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm", compareId === e.id && "bg-teal-50")}>
                    <span className="tnum w-28">{fmtDate(e.startedAt.slice(0, 10), "long")}</span>
                    <span className="w-10 text-xs font-semibold text-ink-500">{e.type}</span>
                    <span className="min-w-0 flex-1 truncate">{data.canNotes && e.note?.diagnosis ? <b className="font-medium">{e.note.diagnosis}</b> : e.reason || "—"} <span className="text-ink-500">· {e.doctor}</span></span>
                    {data.canNotes && e.note && <Chip s={NOTE[e.note.status]} />}
                    <Button size="sm" variant="ghost" onClick={() => { setCompareId(e.id); setCompareOpen(true); }} aria-pressed={compareId === e.id}>Review <ChevronRight /></Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          </div>
        </main>

        {/* Previous visit reviewer — side by side with the draft */}
        <aside aria-label="Previous visit" className={cn("no-print border-l border-line bg-paper-50 max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-40 max-xl:w-[min(380px,100vw)] max-xl:shadow-[var(--shadow-panel)]", compareOpen && compare ? "block xl:w-[380px]" : "hidden xl:block xl:w-12")}>
          {compareOpen && compare ? (
            <div className="sticky top-0 max-h-[calc(100dvh-170px)] overflow-y-auto p-4 scrollbar-thin">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-teal-700">Previous visit</div>
                  <h2 className="text-base font-semibold">{fmtDate(compare.startedAt.slice(0, 10), "long")} · {compare.type}</h2>
                  <p className="text-xs text-ink-500">{compare.doctor} · {compare.department}</p>
                </div>
                <Button size="icon" variant="ghost" onClick={() => setCompareOpen(false)} aria-label="Hide previous visit"><PanelRightClose /></Button>
              </div>
              <Select aria-label="Choose visit to review" className="mb-3 h-8" value={compare.id} onChange={(e) => setCompareId(e.target.value)}>
                {past.map((e) => <option key={e.id} value={e.id}>{fmtDate(e.startedAt.slice(0, 10))} · {e.type} · {e.doctor}</option>)}
              </Select>
              <motion.div key={compare.id} initial={m.fade.initial} animate={m.fade.animate} transition={m.fade.transition}>
              {data.canNotes && compare.note ? <NoteReadOnly note={compare.note} fmt={fmt} /> : <p className="text-sm text-ink-500">{data.canNotes ? "No note recorded." : "Notes restricted."}</p>}
              {compare.prescriptions.length > 0 && (<><h3 className="mb-1 mt-4 text-xs font-semibold text-ink-500">Prescribed</h3><ul className="space-y-1 text-sm">{compare.prescriptions.flatMap((r) => r.items).map((i) => <li key={i.id}>{i.drug} — {i.dose}, {i.frequency} × {i.durationDays}d</li>)}</ul></>)}
              {compare.labs.length > 0 && (<><h3 className="mb-1 mt-4 text-xs font-semibold text-ink-500">Results</h3><ul className="space-y-1 text-sm">{compare.labs.map((l) => <li key={l.id} className="flex justify-between gap-2"><span>{l.test}</span><span className={cn("tnum", l.flag && "font-semibold text-alert")}>{l.value ? `${l.value} ${l.unit}` : LAB[l.status].label}</span></li>)}</ul></>)}
              </motion.div>
            </div>
          ) : (
            past.length > 0 && <div className="sticky top-0 hidden p-2 xl:block"><Button size="icon" variant="ghost" onClick={() => setCompareOpen(true)} aria-label="Show previous visit" title="Review previous visit"><PanelRightOpen /></Button></div>
          )}
        </aside>
      </div>
    </div>
  );
}

function SectionTitle({ id, Icon, title }: { id: string; Icon: typeof Stethoscope; title: string }) {
  return <h2 id={id} className="mb-2 flex items-center gap-2 text-base font-semibold"><Icon className="size-4 text-teal-600" aria-hidden />{title}</h2>;
}
function Restricted() {
  return <p className="flex items-center gap-2 rounded-md bg-paper-200 px-3 py-2 text-sm text-ink-500"><Lock className="size-4" aria-hidden />Clinical notes are restricted for your role.</p>;
}

function VitalsForm({ encounterId }: { encounterId: string }) {
  const { exec, pending, error } = useAction();
  const empty = { temp: "", pulse: "", bpSystolic: "", bpDiastolic: "", respRate: "", spo2: "", weightKg: "", heightCm: "" };
  const [v, setV] = React.useState(empty);
  useUnsavedChanges("vitals", Object.values(v).some((x) => x.trim() !== ""));
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const clean = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ""));
  return (
    <form className="mb-3 rounded-lg border border-line bg-paper-50 p-3" onSubmit={(e) => { e.preventDefault(); exec(() => vitalsAction(encounterId, clean), { onSuccess: () => setV(empty) }); }}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        <Field label="Temp °C" htmlFor="v-t"><Input id="v-t" inputMode="decimal" placeholder="37.0" value={v.temp} onChange={set("temp")} /></Field>
        <Field label="Pulse /min" htmlFor="v-p"><Input id="v-p" inputMode="numeric" value={v.pulse} onChange={set("pulse")} /></Field>
        <Field label="BP sys" htmlFor="v-s"><Input id="v-s" inputMode="numeric" value={v.bpSystolic} onChange={set("bpSystolic")} /></Field>
        <Field label="BP dia" htmlFor="v-d"><Input id="v-d" inputMode="numeric" value={v.bpDiastolic} onChange={set("bpDiastolic")} /></Field>
        <Field label="Resp /min" htmlFor="v-r"><Input id="v-r" inputMode="numeric" value={v.respRate} onChange={set("respRate")} /></Field>
        <Field label="SpO₂ %" htmlFor="v-o"><Input id="v-o" inputMode="numeric" value={v.spo2} onChange={set("spo2")} /></Field>
        <Field label="Weight kg" htmlFor="v-w"><Input id="v-w" inputMode="decimal" value={v.weightKg} onChange={set("weightKg")} /></Field>
        <Field label="Height cm" htmlFor="v-h"><Input id="v-h" inputMode="numeric" value={v.heightCm} onChange={set("heightCm")} /></Field>
      </div>
      <FormError message={error} />
      <div className="mt-2 flex justify-end"><Button type="submit" variant="primary" size="sm" loading={pending} disabled={Object.keys(clean).length === 0}>Record vitals</Button></div>
    </form>
  );
}

function VitalsTable({ vitals, fmt }: { vitals: V[]; fmt: Intl.DateTimeFormat }) {
  if (!vitals.length) return <p className="text-sm text-ink-500">No vitals recorded yet.</p>;
  const temp = (t: number | null) => (t === null ? "—" : `${Math.floor(t / 10)}.${t % 10}`);
  const kg = (g: number | null) => (g === null ? "—" : `${Math.floor(g / 1000)}.${String(Math.floor((g % 1000) / 100))}`);
  const flag = (bad: boolean) => (bad ? "font-semibold text-alert" : "");
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-paper-50">
      <table className="tnum w-full min-w-[640px] text-sm">
        <thead><tr className="border-b border-line text-left text-xs text-ink-500"><th className="px-3 py-1.5 font-medium">Recorded</th><th className="font-medium">Temp °C</th><th className="font-medium">Pulse</th><th className="font-medium">BP mmHg</th><th className="font-medium">Resp</th><th className="font-medium">SpO₂ %</th><th className="font-medium">Wt kg</th><th className="px-3 font-medium">By</th></tr></thead>
        <tbody>
          {vitals.map((v, i) => (
            <tr key={v.id} className={cn("border-b border-line last:border-0", i === 0 && "bg-teal-50/50")}>
              <td className="whitespace-nowrap px-3 py-1.5">{fmt.format(new Date(v.at))}</td>
              <td className={flag((v.tempDeciC ?? 370) >= 380 || (v.tempDeciC ?? 370) < 355)}>{temp(v.tempDeciC)}</td>
              <td className={flag((v.pulse ?? 80) > 110 || (v.pulse ?? 80) < 50)}>{v.pulse ?? "—"}</td>
              <td className={flag((v.bpSystolic ?? 120) >= 160 || (v.bpSystolic ?? 120) < 90)}>{v.bpSystolic ? `${v.bpSystolic}/${v.bpDiastolic ?? "—"}` : "—"}</td>
              <td>{v.respRate ?? "—"}</td>
              <td className={flag((v.spo2 ?? 98) < 94)}>{v.spo2 ?? "—"}</td>
              <td>{kg(v.weightG)}</td>
              <td className="truncate px-3 text-ink-500">{v.by}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FIELDS: { k: keyof NoteContent; label: string; rows: number; hint?: string }[] = [
  { k: "complaint", label: "Presenting complaint", rows: 2 },
  { k: "history", label: "History", rows: 4 },
  { k: "examination", label: "Examination", rows: 3 },
  { k: "diagnosis", label: "Diagnosis (clinician)", rows: 2, hint: "Entered and confirmed by the treating doctor." },
  { k: "plan", label: "Plan & advice", rows: 3 },
];

function NoteEditor({ enc, canWrite, fmt }: { enc: Enc; canWrite: boolean; fmt: Intl.DateTimeFormat }) {
  const note = enc.note;
  const base: NoteContent = { complaint: note?.complaint ?? enc.reason ?? "", history: note?.history ?? "", examination: note?.examination ?? "", diagnosis: note?.diagnosis ?? "", plan: note?.plan ?? "" };
  const [c, setC] = React.useState<NoteContent>(base);
  const [amending, setAmending] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [saved, setSaved] = React.useState<string | null>(note?.updatedAt ?? null);
  const [saving, setSaving] = React.useState(false);
  const { exec, pending, error } = useAction();
  const signed = note?.status === "SIGNED";
  const editing = canWrite && enc.status === "OPEN" && (!signed || amending);
  const dirty = JSON.stringify(c) !== JSON.stringify(base);
  const lastSaved = React.useRef(JSON.stringify(base));
  useUnsavedChanges(amending ? "note amendment" : "note changes", editing && JSON.stringify(c) !== lastSaved.current);

  // Draft autosave (debounced) — never for signed notes.
  React.useEffect(() => {
    if (!editing || signed || !dirty) return;
    const t = setTimeout(async () => {
      setSaving(true);
      const r = await saveNoteAction(enc.id, c);
      setSaving(false);
      if (r.ok) { setSaved(r.data.updatedAt); lastSaved.current = JSON.stringify(c); }
    }, 1200);
    return () => clearTimeout(t);
  }, [c, editing, signed, dirty, enc.id]);

  if (!editing) {
    return note ? <div className="rounded-lg border border-line bg-paper-50 p-4"><NoteReadOnly note={note} fmt={fmt} />{canWrite && signed && enc.status === "OPEN" && <Button size="sm" className="mt-3" onClick={() => setAmending(true)}><FilePen /> Amend signed note</Button>}</div>
      : <p className="text-sm text-ink-500">{canWrite ? "Encounter is closed." : "No note yet — the treating doctor writes the consultation note."}</p>;
  }
  return (
    <form className={cn("rounded-lg border bg-paper-50 p-4", amending ? "border-warn/50" : "border-line")} onSubmit={(e) => e.preventDefault()}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Chip s={NOTE[signed ? "SIGNED" : "DRAFT"]} label={amending ? `Amending v${note!.version}` : undefined} />
        <span className="text-xs text-ink-500" aria-live="polite">{amending ? "Changes are saved as an amendment with your reason." : saving ? "Saving draft…" : saved ? `Draft saved ${fmt.format(new Date(saved))}` : "Draft — autosaves as you type"}</span>
      </div>
      <div className="grid gap-3">
        {FIELDS.map((f) => (
          <Field key={f.k} label={f.label} htmlFor={`n-${f.k}`} hint={f.hint}>
            <Textarea id={`n-${f.k}`} rows={f.rows} value={c[f.k]} onChange={(e) => setC({ ...c, [f.k]: e.target.value })} className={f.k === "diagnosis" ? "font-medium" : ""} />
          </Field>
        ))}
        {amending && <Field label="Reason for amendment" htmlFor="n-reason"><Input id="n-reason" required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Corrected dosage advice after lab result" /></Field>}
      </div>
      <FormError message={error} />
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {amending ? (
          <>
            <Button type="button" variant="ghost" onClick={() => { setAmending(false); setC(base); }}>Discard amendment</Button>
            <Button type="button" variant="primary" loading={pending} disabled={!dirty || reason.trim().length < 5} onClick={() => exec(() => amendNoteAction(enc.id, { ...c, reason }), { onSuccess: () => setAmending(false) })}>Save amendment</Button>
          </>
        ) : (
          <>
            <Button type="button" onClick={() => exec(() => saveNoteAction(enc.id, c), { successMessage: "Draft saved", onSuccess: (d) => setSaved(d.updatedAt) })} loading={pending}>Save draft</Button>
            <Button type="button" variant="primary" loading={pending} disabled={!c.diagnosis.trim() || !c.complaint.trim()} onClick={() => exec(() => signNoteAction(enc.id, c))}><ShieldCheck /> Sign note</Button>
          </>
        )}
      </div>
    </form>
  );
}

function NoteReadOnly({ note, fmt }: { note: Note; fmt: Intl.DateTimeFormat }) {
  return (
    <div className="text-sm">
      <div className="mb-2 flex flex-wrap items-center gap-2"><Chip s={NOTE[note.status]} />{note.signedAt && <span className="text-xs text-ink-500">Signed by {note.signedBy} · {fmt.format(new Date(note.signedAt))}{note.version > 1 ? ` · v${note.version}` : ""}</span>}</div>
      <dl className="space-y-2">
        {FIELDS.map((f) => note[f.k] ? <div key={f.k}><dt className="text-xs font-medium text-ink-500">{f.label}</dt><dd className={cn("whitespace-pre-wrap", f.k === "diagnosis" && "font-semibold")}>{note[f.k]}</dd></div> : null)}
      </dl>
      {note.amendments.length > 0 && (
        <details className="mt-3 rounded-md border border-warn/30 bg-warn-bg/50 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-warn">{note.amendments.length} amendment{note.amendments.length > 1 ? "s" : ""} (audited)</summary>
          <ul className="mt-2 space-y-2 text-xs">
            {note.amendments.map((a) => <li key={a.id}><b>{a.by}</b> · {fmt.format(new Date(a.at))} — {a.reason}<div className="mt-0.5 text-ink-500">Previous diagnosis: {String(a.previous.diagnosis ?? "")}</div></li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

function RxList({ list, canCancel, fmt }: { list: Rx[]; canCancel: boolean; fmt: Intl.DateTimeFormat }) {
  const { exec, pending } = useAction();
  return (
    <ul className="mb-3 space-y-2">
      {list.map((r) => (
        <li key={r.id} className="rounded-lg border border-line bg-paper-50 p-3">
          <div className="mb-1.5 flex items-center gap-2"><Chip s={RX[r.status]} />{r.authorizedAt && <span className="text-xs text-ink-500">Authorised {fmt.format(new Date(r.authorizedAt))}</span>}{canCancel && r.status === "AUTHORIZED" && <Button size="sm" variant="ghost" className="ml-auto" loading={pending} onClick={() => exec(() => cancelRxAction(r.id))}>Cancel</Button>}</div>
          <ul className="space-y-0.5 text-sm">{r.items.map((i) => <li key={i.id}><b className="font-medium">{i.drug}</b> — {i.dose}, {i.frequency} × {i.durationDays} days <span className="tnum text-ink-500">(qty {i.quantity}){i.instructions ? ` · ${i.instructions}` : ""}</span></li>)}</ul>
        </li>
      ))}
    </ul>
  );
}

function RxComposer({ encounterId, drugs, allergies }: { encounterId: string; drugs: ChartData["drugs"]; allergies: string[] }) {
  const { exec, pending, error } = useAction();
  const blank = { drugId: "", dose: "1 tab", frequency: "BD", durationDays: "5", quantity: "10", instructions: "" };
  const [items, setItems] = React.useState([blank]);
  useUnsavedChanges("prescription", items.some((it) => it.drugId !== ""));
  const upd = (i: number, k: keyof typeof blank, v: string) => setItems(items.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const allergyHit = items.map((it) => drugs.find((d) => d.id === it.drugId)).filter((d) => d && allergies.some((a) => d.label.toLowerCase().includes(a.toLowerCase().split(" ")[0])));
  return (
    <form className="rounded-lg border border-line bg-paper-50 p-3" onSubmit={(e) => { e.preventDefault(); exec(() => prescribeAction(encounterId, { items: items.filter((i) => i.drugId) }), { onSuccess: () => setItems([blank]) }); }}>
      <p className="mb-2 text-xs text-ink-500">Doctor-authorised only. Pharmacy dispenses exactly what is authorised here.</p>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,2.2fr)_1fr_1fr_80px_80px_auto]">
            <Select aria-label="Medicine" className="col-span-2 sm:col-span-1" value={it.drugId} onChange={(e) => upd(i, "drugId", e.target.value)}>
              <option value="">Choose medicine…</option>
              {drugs.map((d) => <option key={d.id} value={d.id}>{d.label}{d.stock === 0 ? " — out of stock" : ""}</option>)}
            </Select>
            <Input aria-label="Dose" value={it.dose} onChange={(e) => upd(i, "dose", e.target.value)} />
            <Select aria-label="Frequency" value={it.frequency} onChange={(e) => upd(i, "frequency", e.target.value)}>{["OD", "BD", "TDS", "QID", "HS", "SOS", "Stat"].map((f) => <option key={f}>{f}</option>)}</Select>
            <Input aria-label="Days" inputMode="numeric" value={it.durationDays} onChange={(e) => upd(i, "durationDays", e.target.value)} />
            <Input aria-label="Quantity" inputMode="numeric" value={it.quantity} onChange={(e) => upd(i, "quantity", e.target.value)} />
            <Button type="button" size="icon" variant="ghost" aria-label="Remove line" disabled={items.length === 1} onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 /></Button>
            <Input aria-label="Instructions" className="col-span-2 sm:col-span-6" placeholder="Instructions (e.g. after food)" value={it.instructions} onChange={(e) => upd(i, "instructions", e.target.value)} />
          </div>
        ))}
      </div>
      {allergyHit.length > 0 && <p role="alert" className="mt-2 flex items-center gap-1 text-sm font-medium text-alert"><AlertTriangle className="size-4" aria-hidden />Check allergy: patient is recorded allergic to {allergies.join(", ")}.</p>}
      <FormError message={error} />
      <div className="mt-2 flex justify-between gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={() => setItems([...items, blank])}><Plus /> Add medicine</Button>
        <Button type="submit" size="sm" variant="primary" loading={pending} disabled={!items.some((i) => i.drugId)}><ShieldCheck /> Authorise prescription</Button>
      </div>
    </form>
  );
}

function LabOrderForm({ encounterId, tests }: { encounterId: string; tests: ChartData["tests"] }) {
  const { exec, pending, error } = useAction();
  const [sel, setSel] = React.useState<string[]>([]);
  useUnsavedChanges("lab order", sel.length > 0);
  const [priority, setPriority] = React.useState("Routine");
  return (
    <form className="mb-3 rounded-lg border border-line bg-paper-50 p-3" onSubmit={(e) => { e.preventDefault(); exec(() => orderLabAction(encounterId, { testIds: sel, priority }), { onSuccess: () => setSel([]) }); }}>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Order tests</legend>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 2xl:grid-cols-3">
          {tests.map((t) => (
            <label key={t.id} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm", sel.includes(t.id) ? "border-teal-500 bg-teal-50" : "border-line hover:border-ink-400")}>
              <input type="checkbox" aria-label={`${t.name}, ${formatMoney(t.price)}`} className="size-4 accent-[var(--color-teal-600)]" checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} />
              <span className="min-w-0 flex-1 truncate">{t.name}</span><span className="tnum text-xs text-ink-500">{formatMoney(t.price)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormError message={error} />
      <div className="mt-2 flex items-center justify-end gap-2">
        <Select aria-label="Priority" className="h-8 w-28" value={priority} onChange={(e) => setPriority(e.target.value)}><option>Routine</option><option>Urgent</option></Select>
        <Button type="submit" size="sm" variant="primary" loading={pending} disabled={!sel.length}>Order {sel.length || ""} test{sel.length === 1 ? "" : "s"}</Button>
      </div>
    </form>
  );
}

function ResultsTable({ encounters, fmt }: { encounters: Enc[]; fmt: Intl.DateTimeFormat }) {
  const labs = encounters.flatMap((e) => e.labs.map((l) => ({ ...l, enc: e })));
  if (!labs.length) return <p className="text-sm text-ink-500">No lab orders.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-paper-50">
      <table className="w-full min-w-[560px] text-sm">
        <thead><tr className="border-b border-line text-left text-xs text-ink-500"><th className="px-3 py-1.5 font-medium">Test</th><th className="font-medium">Result</th><th className="font-medium">Reference</th><th className="font-medium">Status</th><th className="px-3 font-medium">Timestamps</th></tr></thead>
        <tbody>
          {labs.map((l) => (
            <tr key={l.id} className="border-b border-line align-top last:border-0">
              <td className="px-3 py-2"><span className="font-medium">{l.test}</span>{l.priority === "Urgent" && <span className="ml-1.5 rounded bg-alert px-1 text-xs font-bold text-white">URGENT</span>}</td>
              <td className="tnum py-2">{l.value ? <span className={cn(l.flag && "font-semibold text-alert")}>{l.value} {l.unit}{l.flag ? ` · ${l.flag}` : ""}</span> : <span className="text-ink-400">Pending</span>}{l.note && <span className="block text-xs text-ink-500">{l.note}</span>}</td>
              <td className="tnum py-2 text-ink-500">{l.refRange} {l.unit}</td>
              <td className="py-2"><Chip s={LAB[l.status]} /></td>
              <td className="tnum px-3 py-2 text-xs text-ink-500">
                <div className="flex items-center gap-1"><Clock className="size-3" aria-hidden />Ordered {fmt.format(new Date(l.orderedAt))}</div>
                {l.collectedAt && <div>Collected {fmt.format(new Date(l.collectedAt))}</div>}
                {l.verifiedAt && <div className="flex items-center gap-1 text-ok"><CheckCircle2 className="size-3" aria-hidden />Verified {fmt.format(new Date(l.verifiedAt))} · {l.verifiedBy}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CompleteVisit({ enc, today }: { enc: Enc; today: string }) {
  const { exec, pending, error } = useAction();
  const [fu, setFu] = React.useState(addDays(today, 7));
  const [notes, setNotes] = React.useState("");
  const [none, setNone] = React.useState(false);
  const unsigned = enc.note?.status !== "SIGNED";
  return (
    <form className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-[160px_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); exec(() => completeEncounterAction(enc.id, { followUpDate: none ? "" : fu, followUpNotes: notes })); }}>
      <Field label="Follow-up" htmlFor="fu-d"><Input id="fu-d" type="date" min={today} disabled={none} value={fu} onChange={(e) => setFu(e.target.value)} /></Field>
      <Field label="Follow-up instructions" htmlFor="fu-n"><Input id="fu-n" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Review with CBC report" /></Field>
      <Button type="submit" variant="primary" loading={pending} disabled={unsigned} title={unsigned ? "Sign the note first" : undefined}><CheckCircle2 /> Complete visit</Button>
      <label className="flex items-center gap-1.5 text-xs text-ink-500"><input type="checkbox" aria-label="No follow-up needed" checked={none} onChange={(e) => setNone(e.target.checked)} className="accent-[var(--color-teal-600)]" /> No follow-up needed</label>
      {unsigned && <p className="text-xs text-warn sm:col-span-2">Sign the consultation note before completing the visit.</p>}
      <div className="sm:col-span-3"><FormError message={error} /></div>
    </form>
  );
}


function ContextStrip({ latest, flagged, fmt, onOpen }: { latest: V | null; flagged: Lab[]; fmt: Intl.DateTimeFormat; onOpen: (t: "vitals" | "results") => void }) {
  const cell = (label: string, value: string | null, bad: boolean) => (
    <div className="min-w-0"><dt className="text-xs text-ink-500">{label}</dt><dd className={cn("token-face tnum text-lg leading-tight", bad ? "text-alert" : "text-ink-900")}>{value ?? "—"}</dd></div>
  );
  return (
    <div className="mb-5 grid gap-3 @3xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <button type="button" onClick={() => onOpen("vitals")} className="rounded-xl border border-line bg-paper-50 px-4 py-3 text-left hover:border-line-strong">
        <span className="flex items-center justify-between text-sm font-semibold"><span className="inline-flex items-center gap-1.5"><HeartPulse className="size-4 text-teal-700" aria-hidden />Latest vitals</span><span className="tnum text-xs font-normal text-ink-500">{latest ? fmt.format(new Date(latest.at)) : "none recorded"}</span></span>
        {latest && (
          <dl className="mt-2 grid grid-cols-4 gap-3">
            {cell("Temp °C", latest.tempDeciC != null ? (latest.tempDeciC / 10).toFixed(1) : null, (latest.tempDeciC ?? 370) >= 380 || (latest.tempDeciC ?? 370) < 355)}
            {cell("Pulse", latest.pulse != null ? String(latest.pulse) : null, (latest.pulse ?? 80) > 110 || (latest.pulse ?? 80) < 50)}
            {cell("BP", latest.bpSystolic ? `${latest.bpSystolic}/${latest.bpDiastolic ?? "—"}` : null, (latest.bpSystolic ?? 120) >= 160 || (latest.bpSystolic ?? 120) < 90)}
            {cell("SpO₂ %", latest.spo2 != null ? String(latest.spo2) : null, (latest.spo2 ?? 98) < 94)}
          </dl>
        )}
      </button>
      <button type="button" onClick={() => onOpen("results")} className="rounded-xl border border-line bg-paper-50 px-4 py-3 text-left hover:border-line-strong">
        <span className="flex items-center gap-1.5 text-sm font-semibold"><FlaskConical className="size-4 text-teal-700" aria-hidden />Flagged results</span>
        {flagged.length === 0 ? <span className="mt-2 block text-sm text-ink-500">No abnormal verified results.</span> : (
          <ul className="mt-1.5 space-y-1">
            {flagged.map((l) => <li key={l.id} className="flex items-baseline justify-between gap-3 text-sm"><span className="truncate">{l.test}</span><span className="token-face tnum shrink-0 text-alert">{l.value} {l.unit} {l.flag}</span></li>)}
          </ul>
        )}
      </button>
    </div>
  );
}
