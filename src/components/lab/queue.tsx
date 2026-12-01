"use client";

import * as React from "react";
import { BadgeCheck, ChevronRight, Clock, Loader, TestTube2 } from "lucide-react";
import type { LabStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { FormError, Input, Select } from "@/components/ui/form";
import { Chip, LAB } from "@/components/status";
import { useAction } from "@/components/use-action";
import { labAction } from "@/app/actions";
import { cn } from "@/lib/utils";

type O = { id: string; status: LabStatus; priority: string; orderedAt: string; collectedAt: string | null; processingAt: string | null; verifiedAt: string | null; value: string | null; flag: string | null; note: string | null; unit: string; refRange: string; test: string; code: string; sampleType: string; patient: string; mrn: string; doctor: string };

const COLUMNS: { key: LabStatus; title: string }[] = [
  { key: "ORDERED", title: "Ordered" },
  { key: "SAMPLE_COLLECTED", title: "Sample collected" },
  { key: "PROCESSING", title: "Processing" },
  { key: "VERIFIED", title: "Verified (24h)" },
];

export function LabQueue({ orders, timezone, canProcess, canVerify, initialStatus }: { orders: O[]; timezone: string; canProcess: boolean; canVerify: boolean; initialStatus: string }) {
  const [focus, setFocus] = React.useState(initialStatus);
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
  const cols = focus ? COLUMNS.filter((c) => c.key === focus) : COLUMNS;
  // Clock starts after hydration so server and client render the same markup.
  const [now, setNow] = React.useState<number | null>(null);
  React.useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  return (
    <div className="px-4 py-5 md:px-8">
      <div className="-mx-4 mb-5 flex items-center gap-1 overflow-x-auto px-4 pb-1 scrollbar-thin md:mx-0 md:px-0" role="tablist" aria-label="Lab status">
        <button role="tab" aria-selected={!focus} onClick={() => setFocus("")} className={cn("h-10 shrink-0 rounded-lg border px-3.5 text-sm font-semibold", !focus ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-paper-50 hover:bg-paper-200")}>All steps</button>
        {COLUMNS.map((c, i) => (
          <React.Fragment key={c.key}>
            {i > 0 && <ChevronRight className="size-4 shrink-0 text-ink-400" aria-hidden />}
            <button role="tab" aria-selected={focus === c.key} onClick={() => setFocus(c.key)} className={cn("flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 text-sm font-semibold", focus === c.key ? "border-navy-900 bg-navy-900 text-white" : "border-line-strong bg-paper-50 hover:bg-paper-200")}>
              {c.title}<span className={cn("token-face tnum rounded-md px-1.5 text-[15px]", focus === c.key ? "bg-white/15" : "bg-paper-200")}>{orders.filter((o) => o.status === c.key).length}</span>
            </button>
          </React.Fragment>
        ))}
      </div>
      <div className={cn("grid gap-4", cols.length > 1 ? "lg:grid-cols-2 2xl:grid-cols-4" : "")}>
        {cols.map((c) => {
          const list = orders.filter((o) => o.status === c.key).sort((a, b) => (Number(b.priority === "Urgent") - Number(a.priority === "Urgent")) || (c.key === "VERIFIED" ? since(b) - since(a) : since(a) - since(b)));
          return (
            <section key={c.key} aria-labelledby={`lc-${c.key}`} className="min-w-0">
              <h2 id={`lc-${c.key}`} className="mb-2.5 flex items-center gap-2 text-[15px] font-bold"><Chip s={LAB[c.key]} label={c.title} /><span className="tnum text-ink-500">{list.length}</span></h2>
              {list.length === 0 ? <p className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-sm text-ink-500">{c.key === "VERIFIED" ? "Nothing verified in the last 24 hours." : "Nothing at this step."}</p> : (
                <ul className="space-y-2.5">{list.map((o) => <OrderCard key={o.id} o={o} fmt={fmt} now={now} canProcess={canProcess} canVerify={canVerify} />)}</ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function OrderCard({ o, fmt, now, canProcess, canVerify }: { o: O; fmt: Intl.DateTimeFormat; now: number | null; canProcess: boolean; canVerify: boolean }) {
  const { exec, pending, error } = useAction();
  const [value, setValue] = React.useState(o.value ?? "");
  const [flag, setFlag] = React.useState(o.flag ?? "");
  const [flagTouched, setFlagTouched] = React.useState(!!o.flag);
  const [note, setNote] = React.useState(o.note ?? "");
  const dirty = value !== (o.value ?? "") || flag !== (o.flag ?? "") || note !== (o.note ?? "");
  const urgent = o.priority === "Urgent";
  const waited = now ? Math.max(0, Math.round((now - since(o)) / 60000)) : null;
  // Suggest the flag from the reference range; the technician can always override it.
  const suggest = (v: string) => {
    const range = o.refRange.match(/(-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)/);
    const n = Number(v);
    if (!range || v.trim() === "" || Number.isNaN(n)) return "";
    return n < Number(range[1]) ? "LOW" : n > Number(range[2]) ? "HIGH" : "";
  };
  return (
    <li className={cn("rounded-xl border bg-paper-50 p-3.5", urgent ? "border-alert/40 shadow-[inset_4px_0_0_var(--color-alert)]" : "border-line")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[16px] font-bold leading-snug">{o.test}{urgent && <span className="ml-2 rounded bg-alert px-1.5 align-middle text-xs font-bold text-white">Urgent</span>}</p>
          <p className="truncate text-sm"><span className="font-semibold">{o.patient}</span> <span className="token-face tnum text-ink-500">{o.mrn}</span></p>
        </div>
        {o.status !== "VERIFIED" && waited !== null && <span className={cn("tnum inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-sm font-semibold", waited >= 60 ? "bg-alert-bg text-alert" : waited >= 30 ? "bg-warn-bg text-warn" : "text-ink-500")} title="Time at this step"><Clock className="size-3.5" aria-hidden />{waited < 60 ? `${waited} min` : `${Math.floor(waited / 60)} h ${waited % 60} min`}</span>}
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-500">
        <span className="inline-flex items-center gap-1 rounded bg-paper-200 px-1.5 py-0.5 font-semibold text-ink-700"><TestTube2 className="size-3.5" aria-hidden />{o.sampleType}</span>
        <span>Ordered by {o.doctor}, <span className="tnum">{fmt.format(new Date(o.orderedAt))}</span></span>
        <span className="token-face">{o.code}</span>
      </p>
      {!canProcess && o.status !== "VERIFIED" && (
        <p className="mt-2 rounded-md bg-paper-200 px-2 py-1 text-xs text-ink-700">Next: {o.status === "ORDERED" ? "sample collection" : o.status === "SAMPLE_COLLECTED" ? "processing" : "result entry and verification"} by lab staff</p>
      )}
      {o.status === "ORDERED" && canProcess && <Button variant="primary" className="mt-3 w-full" loading={pending} onClick={() => exec(() => labAction(o.id, "collect"))}><TestTube2 /> Mark sample collected</Button>}
      {o.status === "SAMPLE_COLLECTED" && canProcess && <Button variant="primary" className="mt-3 w-full" loading={pending} onClick={() => exec(() => labAction(o.id, "process"))}><Loader /> Start processing</Button>}
      {o.status === "PROCESSING" && canProcess && (
        <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); exec(() => labAction(o.id, "result", { value, flag, note })); }}>
          <div className="rounded-lg bg-paper-100 p-2.5">
            <div className="flex items-baseline justify-between text-xs text-ink-500"><span>Result</span><span className="tnum">Reference <b className="token-face text-ink-900">{o.refRange}</b> {o.unit}</span></div>
            <div className="mt-1 grid grid-cols-[minmax(0,1fr)_120px] items-center gap-2">
              <div className="relative">
                <Input aria-label={`Result for ${o.test} in ${o.unit}`} inputMode="decimal" value={value} onChange={(e) => { setValue(e.target.value); if (!flagTouched) setFlag(suggest(e.target.value)); }} placeholder="Value" className="token-face h-11 pr-16 text-lg" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-ink-500">{o.unit}</span>
              </div>
              <Select aria-label="Flag" value={flag} onChange={(e) => { setFlag(e.target.value); setFlagTouched(true); }} className={cn("h-11", flag && "font-semibold text-alert")}><option value="">Normal</option><option>LOW</option><option>HIGH</option><option>ABNORMAL</option><option>CRITICAL</option></Select>
            </div>
            {!flagTouched && flag && <p className="mt-1 text-xs text-warn" aria-live="polite">Flag suggested from the reference range. Change it if needed.</p>}
          </div>
          <Input aria-label="Comment" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Comment (optional)" />
          <div className="flex gap-2">
            <Button type="submit" size="sm" loading={pending} disabled={!value.trim() || !dirty}>Save result</Button>
            {canVerify && <Button type="button" size="sm" variant="primary" disabled={!o.value || dirty} loading={pending} onClick={() => exec(() => labAction(o.id, "verify"))} title={!o.value || dirty ? "Save the result first" : undefined}><BadgeCheck /> Verify & publish</Button>}
          </div>
        </form>
      )}
      {o.status === "VERIFIED" && (
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2">
          <span className={cn("token-face tnum text-xl", o.flag ? "text-alert" : "text-ink-900")}>{o.value} <span className="font-sans text-sm font-normal">{o.unit}</span></span>
          {o.flag && <span className="rounded bg-alert px-1.5 text-xs font-bold text-white">{o.flag}</span>}
          <span className="tnum text-xs text-ok">Verified {o.verifiedAt ? fmt.format(new Date(o.verifiedAt)) : ""}</span>
        </p>
      )}
      <FormError message={error} />
    </li>
  );
}

/** When the order entered its current step. */
function since(o: O) {
  const t = o.status === "SAMPLE_COLLECTED" ? o.collectedAt : o.status === "PROCESSING" ? o.processingAt : o.status === "VERIFIED" ? o.verifiedAt : o.orderedAt;
  return new Date(t ?? o.orderedAt).getTime();
}
