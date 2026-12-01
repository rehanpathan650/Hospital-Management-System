"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CalendarPlus, Footprints, FolderOpen, Loader2, Search, UserPlus } from "lucide-react";
import { searchPatientsAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { RegisterForm } from "@/components/patients/register-form";

type Hit = { id: string; mrn: string; name: string; dob: string; sex: string; phone: string; allergies: string[] };

/**
 * Registration starts with a search so staff reuse an existing record instead of creating a duplicate.
 * The new-patient form opens only on request and carries over the name typed in the search.
 */
export function FindOrRegister({ today, returnTo, initialQ }: { today: string; returnTo: string | null; initialQ: string }) {
  const [q, setQ] = React.useState(initialQ);
  const [hits, setHits] = React.useState<Hit[] | null>(null);
  const [state, setState] = React.useState<"idle" | "loading" | "error">("idle");
  // Snapshot of the typed name when "Register" is chosen; later searches never reset the form.
  const [registering, setRegistering] = React.useState<{ firstName: string; lastName: string } | null>(null);
  const formRef = React.useRef<HTMLDivElement>(null);
  const seq = React.useRef(0);

  React.useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits(null); setState("idle"); return; }
    const id = ++seq.current;
    setState("loading");
    const t = setTimeout(async () => {
      try {
        const r = await searchPatientsAction(term);
        if (id !== seq.current) return; // a newer search is in flight
        if (r.ok) { setHits(r.data as Hit[]); setState("idle"); } else setState("error");
      } catch {
        if (id === seq.current) setState("error");
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  React.useEffect(() => {
    if (registering) formRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [registering]);

  // Name-like searches prefill the form; MRNs and phone numbers do not.
  const words = /^[\p{L}' .-]+$/u.test(q.trim()) ? q.trim().split(/\s+/) : [];
  const initialName = { firstName: words[0] ?? "", lastName: words.slice(1).join(" ") };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
      <section aria-labelledby="find-h" className="rounded-xl border border-line bg-paper-50 p-4 xl:sticky xl:top-4">
        <h2 id="find-h" className="flex items-center gap-2 text-lg font-bold"><span className="token-face grid size-7 place-items-center rounded-md bg-navy-900 text-sm text-white">1</span>Find the patient first</h2>
        <p className="mb-3 text-sm text-ink-500">Search by name, MRN or phone. Most patients already have a record.</p>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
          <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="e.g. Kulkarni, SCH-100016, 90000 10016" aria-label="Search existing patients" aria-describedby="find-status" className="pl-8" />
        </div>
        <p id="find-status" className="mt-2 min-h-5 text-xs text-ink-500" aria-live="polite">
          {state === "loading" ? <span className="inline-flex items-center gap-1"><Loader2 className="size-3.5 animate-spin" aria-hidden />Searching…</span>
            : state === "error" ? <span className="text-alert">Search failed. Check the connection and keep typing to retry.</span>
            : hits === null ? "Type at least 2 characters."
            : hits.length === 0 ? "No existing record matches."
            : `${hits.length}${hits.length === 8 ? "+" : ""} possible match${hits.length === 1 ? "" : "es"}. Check name and date of birth before choosing.`}
        </p>
        {hits && hits.length > 0 && (
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {hits.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{h.name}</p>
                  <p className="tnum text-xs text-ink-500">{h.mrn}{h.dob ? ` · DOB ${h.dob}` : ""} · {h.sex.toLowerCase()}{h.phone ? ` · ${h.phone}` : ""}</p>
                  {h.allergies.length > 0 && <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-alert"><AlertTriangle className="size-3.5" aria-hidden />{h.allergies.join(", ")}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" asChild><Link href={`/opd?walkin=1&patient=${h.id}`}><Footprints /> Walk-in</Link></Button>
                  <Button size="sm" asChild><Link href={`/opd?book=1&patient=${h.id}`}><CalendarPlus /> Book</Link></Button>
                  <Button size="sm" variant="ghost" asChild><Link href={`/patients/${h.id}`}><FolderOpen /> Record</Link></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!registering ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold"><span className="token-face grid size-7 place-items-center rounded-md bg-paper-200 text-sm text-ink-700">2</span>Register a new patient</h2>
          <p className="max-w-prose text-[15px] text-ink-500">Search first. If nobody in the list is this patient, create a new record here. The form checks for duplicates again before saving.</p>
          <Button variant={hits && hits.length === 0 ? "primary" : "secondary"} onClick={() => setRegistering(initialName)}><UserPlus /> Register a new patient</Button>
          {hits && hits.length > 0 && <span className="text-sm font-semibold text-warn">Only if none of the matches is this patient.</span>}
        </div>
      ) : (
        <section aria-labelledby="reg-h" ref={formRef}>
          <h2 id="reg-h" className="mb-3 flex items-center gap-2 text-lg font-bold"><span className="token-face grid size-7 place-items-center rounded-md bg-navy-900 text-sm text-white">2</span>New patient details</h2>
          <RegisterForm today={today} returnTo={returnTo} initialName={registering} />
        </section>
      )}
    </div>
  );
}
