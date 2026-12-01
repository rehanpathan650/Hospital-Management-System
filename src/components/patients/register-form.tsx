"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Plus, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import { useUnsavedChanges } from "@/components/unsaved";
import { cn } from "@/lib/utils";
import { registerPatientAction } from "@/app/actions";

type Dup = { id: string; mrn: string; name: string; dob: string; phone: string; match: string };

export function RegisterForm({ today, returnTo, initialName }: { today: string; returnTo: string | null; initialName?: { firstName: string; lastName: string } }) {
  const router = useRouter();
  const { exec, pending, error, setError } = useAction();
  const [f, setF] = React.useState({ firstName: initialName?.firstName ?? "", lastName: initialName?.lastName ?? "", dob: "", sex: "", phone: "", email: "", address: "", bloodGroup: "", emergencyName: "", emergencyPhone: "" });
  const [allergies, setAllergies] = React.useState<string[]>([]);
  const [allergyInput, setAllergyInput] = React.useState("");
  const [nka, setNka] = React.useState(false);
  // Explicit answer to "any allergies?": "" (not asked yet), "some", or "none".
  const [allergyMode, setAllergyMode] = React.useState<"" | "some" | "none">("");
  const [dups, setDups] = React.useState<Dup[] | null>(null);
  const [created, setCreated] = React.useState<{ id: string; mrn: string; name: string } | null>(null);
  const dupRef = React.useRef<HTMLDivElement>(null);
  useUnsavedChanges("patient details", !created && (Object.entries(f).some(([k, v]) => v && v !== (initialName as Record<string, string> | undefined)?.[k]) || allergies.length > 0));
  // Bring the duplicate warning into view and focus it so it can't be missed.
  React.useEffect(() => {
    if (dups && dupRef.current) { dupRef.current.scrollIntoView({ behavior: "smooth", block: "center" }); dupRef.current.focus({ preventScroll: true }); }
  }, [dups]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({ ...f, [k]: e.target.value }); setDups(null); };

  const submit = (confirm: boolean) =>
    exec(() => registerPatientAction({ ...f, allergies, allergiesReviewed: nka || allergies.length > 0, email: f.email, bloodGroup: f.bloodGroup || undefined, address: f.address || undefined, emergencyName: f.emergencyName || undefined, emergencyPhone: f.emergencyPhone || undefined }, confirm), {
      onSuccess: (p) => { setCreated(p); setDups(null); },
    }).then((r) => {
      if (!r.ok && r.code === "POSSIBLE_DUPLICATE") { setDups(r.data as Dup[]); setError(null); }
    });

  if (created) {
    return (
      <div role="status" className="animate-pop overflow-hidden rounded-xl border border-ok/30 bg-paper-50">
        <div className="bg-navy-900 px-6 py-5 text-white">
          <p className="text-sm font-semibold text-teal-100">Patient registered</p>
          <p className="mt-1 text-2xl font-bold">{created.name}</p>
          <p className="token-face tnum mt-2 inline-block rounded-md bg-white px-3 py-1 text-2xl text-navy-900" aria-label={`MRN ${created.mrn}`}>{created.mrn}</p>
        </div>
        <div className="flex flex-wrap gap-2 px-6 py-4">
          {returnTo && <Button variant="primary" onClick={() => router.push(returnTo)}>Back to queue</Button>}
          <Button asChild variant={returnTo ? "secondary" : "primary"}><Link href={`/opd?walkin=1&patient=${created.id}`}>Add as walk-in</Link></Button>
          <Button asChild><Link href={`/opd?book=1&patient=${created.id}`}>Book appointment</Link></Button>
          <Button asChild variant="ghost"><Link href={`/patients/${created.id}`}>Open record</Link></Button>
          <Button variant="ghost" className="ml-auto" onClick={() => { setCreated(null); setF({ firstName: "", lastName: "", dob: "", sex: "", phone: "", email: "", address: "", bloodGroup: "", emergencyName: "", emergencyPhone: "" }); setAllergies([]); setNka(false); setAllergyMode(""); }}>Register another</Button>
        </div>
      </div>
    );
  }

  const ageText = (() => {
    if (!f.dob || !/^\d{4}-\d{2}-\d{2}$/.test(f.dob)) return "";
    const [y, m, d] = f.dob.split("-").map(Number); const [ty, tm, td] = today.split("-").map(Number);
    const years = ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
    if (years < 0) return "";
    if (years >= 2) return `${years} years old`;
    const months = (ty - y) * 12 + (tm - m) - (td < d ? 1 : 0);
    return `${Math.max(0, months)} months old`;
  })();
  const section = "rounded-xl border border-line bg-paper-50 p-4 sm:p-5";
  const title = "mb-3 text-[17px] font-bold";
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submit(false); }} noValidate>
      <fieldset className={cn(section, "grid gap-3 sm:grid-cols-2")}>
        <legend className="sr-only">Who is the patient</legend>
        <p className={cn(title, "sm:col-span-2")}>Who is the patient</p>
        <Field label="First name" htmlFor="r-f"><Input id="r-f" required autoFocus value={f.firstName} onChange={set("firstName")} autoComplete="off" /></Field>
        <Field label="Last name" htmlFor="r-l"><Input id="r-l" value={f.lastName} onChange={set("lastName")} autoComplete="off" /></Field>
        <Field label="Date of birth" htmlFor="r-dob" hint={ageText || undefined}><Input id="r-dob" type="date" max={today} required value={f.dob} onChange={set("dob")} /></Field>
        <Field label="Sex" htmlFor="r-sex"><Select id="r-sex" required value={f.sex} onChange={set("sex")}><option value="">Choose…</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></Select></Field>
      </fieldset>

      <fieldset className={cn(section, "grid gap-3 sm:grid-cols-2")}>
        <legend className="sr-only">How to reach them</legend>
        <p className={cn(title, "sm:col-span-2")}>How to reach them</p>
        <Field label="Mobile" htmlFor="r-p" hint="Used to find the patient next time"><Input id="r-p" type="tel" inputMode="tel" required value={f.phone} onChange={set("phone")} placeholder="+91 98xxx xxxxx" /></Field>
        <Field label="Email (optional)" htmlFor="r-e"><Input id="r-e" type="email" value={f.email} onChange={set("email")} /></Field>
        <Field label="Address (optional)" htmlFor="r-a" className="sm:col-span-2"><Input id="r-a" value={f.address} onChange={set("address")} /></Field>
        <Field label="Emergency contact (optional)" htmlFor="r-en"><Input id="r-en" value={f.emergencyName} onChange={set("emergencyName")} /></Field>
        <Field label="Emergency phone (optional)" htmlFor="r-ep"><Input id="r-ep" type="tel" inputMode="tel" value={f.emergencyPhone} onChange={set("emergencyPhone")} /></Field>
      </fieldset>

      <fieldset className={cn(section, "grid gap-3 sm:grid-cols-2")}>
        <legend className="sr-only">Safety</legend>
        <p className={cn(title, "sm:col-span-2")}>Safety</p>
        <div className="sm:col-span-2">
          <p id="allergy-q" className="mb-2 text-sm font-semibold text-ink-700">Does the patient have any allergies?</p>
          <div role="radiogroup" aria-labelledby="allergy-q" className="grid gap-2 sm:grid-cols-2">
            <button type="button" role="radio" aria-checked={allergyMode === "some"} onClick={() => { setAllergyMode("some"); setNka(false); }} className={cn("flex items-center gap-2 rounded-lg border-2 px-3 py-3 text-left font-semibold", allergyMode === "some" ? "border-alert bg-alert-bg text-alert" : "border-line-strong bg-white hover:border-ink-400")}><AlertTriangle className="size-5" aria-hidden />Yes, record allergies</button>
            <button type="button" role="radio" aria-checked={allergyMode === "none"} disabled={allergies.length > 0} onClick={() => { setAllergyMode("none"); setNka(true); }} className={cn("flex items-center gap-2 rounded-lg border-2 px-3 py-3 text-left font-semibold disabled:opacity-50", allergyMode === "none" ? "border-ok bg-ok-bg text-ok" : "border-line-strong bg-white hover:border-ink-400")}><ShieldCheck className="size-5" aria-hidden />No known allergies</button>
          </div>
          {allergyMode === "" && <p className="mt-2 text-sm text-warn">Ask before registering. If you skip this, the chart shows allergies as not recorded.</p>}
          {allergyMode === "some" && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {allergies.map((a) => (
                <span key={a} className="inline-flex items-center gap-1 rounded-md bg-alert px-2 py-1 text-sm font-semibold text-white">
                  {a}
                  <button type="button" onClick={() => setAllergies(allergies.filter((x) => x !== a))} aria-label={`Remove ${a}`} className="rounded hover:bg-white/20"><X className="size-3.5" /></button>
                </span>
              ))}
              <Input aria-label="Add allergy" className="w-52" placeholder="e.g. Penicillin, then Enter" value={allergyInput} autoFocus onChange={(e) => setAllergyInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && allergyInput.trim()) { e.preventDefault(); setAllergies([...new Set([...allergies, allergyInput.trim()])]); setAllergyInput(""); } }} />
              <Button type="button" size="sm" disabled={!allergyInput.trim()} onClick={() => { setAllergies([...new Set([...allergies, allergyInput.trim()])]); setAllergyInput(""); }}><Plus /> Add</Button>
            </div>
          )}
        </div>
        <Field label="Blood group (optional)" htmlFor="r-bg"><Select id="r-bg" value={f.bloodGroup} onChange={set("bloodGroup")}><option value="">Unknown</option>{["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => <option key={g}>{g}</option>)}</Select></Field>
      </fieldset>

      {dups && (
        <div ref={dupRef} tabIndex={-1} role="alert" className="animate-fade-in rounded-xl border-2 border-warn/50 bg-warn-bg p-4 focus:outline-none">
          <p className="flex items-center gap-2 text-[17px] font-bold text-warn"><AlertTriangle className="size-5" aria-hidden />Possible existing record{dups.length > 1 ? "s" : ""}</p>
          <p className="mt-1 text-sm text-ink-700">Check these before creating a new MRN. Using the existing record keeps the history together.</p>
          <ul className="mt-3 divide-y divide-warn/20 rounded-lg border border-warn/30 bg-paper-50">
            {dups.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1"><b className="text-[15px]">{d.name}</b> <span className="token-face tnum text-ink-500">{d.mrn}</span><span className="tnum block text-ink-500">Born {d.dob}, {d.phone}</span><span className="block text-xs font-semibold text-warn">Matches on {d.match}</span></span>
                <Button size="sm" variant="primary" asChild><Link href={returnTo ? `${returnTo}${returnTo.includes("?") ? "&" : "?"}book=1&patient=${d.id}` : `/patients/${d.id}`}>Use this record</Link></Button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end"><Button type="button" onClick={() => submit(true)} loading={pending}>Not the same person, create new record</Button></div>
        </div>
      )}
      <FormError message={error} />
      <div className="sticky bottom-16 z-10 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-line bg-paper-50/95 px-4 py-3 shadow-[0_-8px_24px_-16px_rgba(15,31,54,0.35)] backdrop-blur md:bottom-3">
        <span className="mr-auto hidden text-sm text-ink-500 sm:inline">Duplicates are checked by name, date of birth and mobile before saving.</span>
        {returnTo && <Button type="button" variant="ghost" onClick={() => router.push(returnTo)}>Cancel</Button>}
        <Button type="submit" variant="primary" size="lg" loading={pending && !dups} disabled={!!dups}>Check and register</Button>
      </div>
    </form>
  );
}
