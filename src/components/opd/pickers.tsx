"use client";

import * as React from "react";
import Link from "next/link";
import { Search, UserPlus, X } from "lucide-react";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { searchPatientsAction, slotsAction } from "@/app/actions";
import { cn } from "@/lib/utils";

export type PatientHit = { id: string; mrn: string; name: string; dob: string; sex: string; phone: string };

export function PatientPicker({ value, onChange, canRegister, autoFocus }: { value: PatientHit | null; onChange: (p: PatientHit | null) => void; canRegister?: boolean; autoFocus?: boolean }) {
  const [q, setQ] = React.useState("");
  const [hits, setHits] = React.useState<PatientHit[] | null>(null);
  const [active, setActive] = React.useState(0);
  React.useEffect(() => {
    if (q.trim().length < 2) { setHits(null); return; }
    const t = setTimeout(async () => {
      const r = await searchPatientsAction(q);
      setHits(r.ok ? r.data : []);
      setActive(0);
    }, 200);
    return () => clearTimeout(t);
  }, [q]);
  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-teal-500/40 bg-teal-50 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{value.name}</div>
          <div className="tnum text-xs text-ink-500">{value.mrn} · {value.sex.charAt(0)} · DOB {value.dob} · {value.phone}</div>
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label="Change patient" onClick={() => onChange(null)}><X /></Button>
      </div>
    );
  }
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
        <Input
          role="combobox"
          aria-expanded={!!hits?.length}
          aria-controls="pt-results"
          aria-label="Find patient by name, MRN or phone"
          placeholder="Name, MRN or phone"
          className="pl-8"
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (!hits?.length) return;
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(hits.length - 1, a + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === "Enter") { e.preventDefault(); onChange(hits[active]); }
          }}
        />
      </div>
      {hits && (
        <ul id="pt-results" role="listbox" className="mt-1 max-h-60 overflow-y-auto rounded-md border border-line bg-paper-50 text-sm">
          {hits.map((h, i) => (
            <li key={h.id} role="option" aria-selected={i === active}>
              <button type="button" onClick={() => onChange(h)} className={cn("flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-paper-200", i === active && "bg-paper-200")}>
                <span className="min-w-0 truncate font-medium">{h.name}</span>
                <span className="tnum shrink-0 text-xs text-ink-500">{h.mrn} · {h.phone}</span>
              </button>
            </li>
          ))}
          {hits.length === 0 && <li className="px-3 py-2 text-ink-500">No patient matches “{q}”.</li>}
        </ul>
      )}
      {canRegister && (
        <Button asChild size="sm" className="mt-2"><Link href={`/patients/new?return=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname + window.location.search : "/opd")}`}><UserPlus /> Register new patient</Link></Button>
      )}
    </div>
  );
}

export function SlotPicker({ doctorId, date, value, onChange }: { doctorId: string; date: string; value: string; onChange: (t: string) => void }) {
  const [state, setState] = React.useState<{ loading: boolean; error?: string; slots?: { time: string; free: boolean; past: boolean }[]; works?: boolean }>({ loading: true });
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    if (!doctorId || !date) return;
    let alive = true;
    let done = false;
    setState({ loading: true });
    slotsAction(doctorId, date)
      .then((r) => {
        done = true;
        if (!alive) return;
        setState(r.ok ? { loading: false, slots: r.data.slots, works: r.data.works } : { loading: false, error: r.error });
      })
      .catch(() => { done = true; if (alive) setState({ loading: false, error: "Couldn't load slots. Check the connection and choose the date again." }); });
    // A request issued while the page refreshes in the background can be dropped; ask again rather than spin.
    const retry = window.setTimeout(() => { if (alive && !done && attempt < 3) setAttempt((a) => a + 1); }, 3000);
    return () => { alive = false; window.clearTimeout(retry); };
  }, [doctorId, date, attempt]);
  if (!doctorId) return <p className="text-sm text-ink-500">Choose a doctor first.</p>;
  if (state.loading) return <div className="h-24 animate-pulse rounded-md bg-paper-200" aria-label="Loading slots" />;
  if (state.error) return <p className="text-sm text-alert">{state.error}</p>;
  if (!state.works) return <p className="rounded-md border border-dashed border-line-strong p-3 text-sm text-ink-500">The doctor has no OPD session on this day.</p>;
  const open = state.slots!.filter((s) => s.free && !s.past).length;
  return (
    <div>
      <p className="mb-1.5 text-xs text-ink-500">{open} open slot{open === 1 ? "" : "s"}</p>
      <div role="radiogroup" aria-label="Time slot" className="grid max-h-52 grid-cols-4 gap-1.5 overflow-y-auto pr-1 scrollbar-thin sm:grid-cols-5">
        {state.slots!.map((s) => {
          const disabled = !s.free || s.past;
          return (
            <button
              key={s.time}
              type="button"
              role="radio"
              aria-checked={value === s.time}
              disabled={disabled}
              onClick={() => onChange(s.time)}
              title={!s.free ? "Booked" : s.past ? "Past" : "Open"}
              className={cn(
                "tnum rounded-md border px-1 py-1.5 text-sm font-medium",
                value === s.time ? "border-teal-600 bg-teal-600 text-white" : "border-line-strong bg-paper-50 hover:border-teal-500",
                disabled && "cursor-not-allowed border-line bg-paper-200 text-ink-400 line-through hover:border-line",
              )}
            >
              {s.time}
            </button>
          );
        })}
      </div>
    </div>
  );
}
