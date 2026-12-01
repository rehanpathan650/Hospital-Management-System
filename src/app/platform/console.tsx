"use client";

import * as React from "react";
import { BarChart3, Building2, Check, Copy, KeyRound, Plus, ShieldAlert, ShieldCheck, Users, UserRound, Activity, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import { cn } from "@/lib/utils";
import { createHospitalAction, resetAdminPasswordAction, setHospitalStatusAction } from "./actions";

type Admin = { id: string; name: string; email: string; active: boolean; mustChangePassword: boolean };
type Hospital = { id: string; slug: string; name: string; status: "ACTIVE" | "SUSPENDED"; createdAt: string; staff: number; patients: number; signIns7d: number; admins: Admin[] };
type Issued = { title: string; email: string; password: string; link?: string };

const fmt = new Intl.NumberFormat("en-IN");
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export function PlatformConsole({ hospitals }: { hospitals: Hospital[] }) {
  const [adding, setAdding] = React.useState(false);
  const [issued, setIssued] = React.useState<Issued | null>(null);
  const [suspending, setSuspending] = React.useState<Hospital | null>(null);
  const origin = useOrigin();
  const active = hospitals.filter((h) => h.status === "ACTIVE").length;
  const totals = hospitals.reduce((a, h) => ({ staff: a.staff + h.staff, patients: a.patients + h.patients, signIns: a.signIns + h.signIns7d }), { staff: 0, patients: 0, signIns: 0 });

  return (
    <>
      <section aria-label="Platform totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Building2 />} label="Active hospitals" value={active} sub={hospitals.length > active ? `${hospitals.length - active} suspended` : "All running"} />
        <Stat icon={<Users />} label="Staff accounts" value={totals.staff} sub="Across all hospitals" />
        <Stat icon={<UserRound />} label="Patients registered" value={totals.patients} sub="Count only, never records" />
        <Stat icon={<Activity />} label="Sign-ins, last 7 days" value={totals.signIns} sub="Staff activity" />
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-ink-900">Hospitals</h2>
            <p className="text-sm text-ink-500">Each runs on its own: separate staff, patients, numbering and billing.</p>
          </div>
          <Button variant="primary" onClick={() => setAdding(true)}><Plus />Add hospital</Button>
        </div>

        {hospitals.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-line-strong bg-paper-50 px-6 py-14 text-center">
            <Building2 className="mx-auto size-8 text-ink-400" aria-hidden />
            <p className="mt-3 font-semibold text-ink-900">No hospitals yet</p>
            <p className="mt-1 text-sm text-ink-500">Add your first customer hospital and give its administrator a sign-in.</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3">
            {hospitals.map((h) => (
              <HospitalCard key={h.id} h={h} origin={origin} onSuspend={() => setSuspending(h)} onIssued={setIssued} />
            ))}
          </ul>
        )}
      </section>

      {adding && <AddHospital onClose={() => setAdding(false)} onCreated={(r) => { setAdding(false); setIssued({ title: `${r.name} is ready`, email: r.adminEmail, password: r.password, link: `${origin}/h/${r.slug}` }); }} origin={origin} />}
      {suspending && <SuspendDialog h={suspending} onClose={() => setSuspending(null)} />}
      {issued && <IssuedDialog issued={issued} onClose={() => setIssued(null)} />}
    </>
  );
}

function useOrigin() {
  const [o, setO] = React.useState("");
  React.useEffect(() => setO(window.location.origin), []);
  return o;
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: number; sub: string }) {
  return (
    <div className="rounded-2xl border border-line bg-paper-50 p-4 shadow-[0_12px_32px_-24px_rgba(8,18,33,0.5)] sm:p-5">
      <div className="flex items-center gap-2 text-sm font-medium text-ink-500"><span className="grid size-7 place-items-center rounded-md bg-teal-50 text-teal-700 [&_svg]:size-4">{icon}</span>{label}</div>
      <p className="mt-3 text-[32px] font-bold leading-none tracking-tight text-ink-900 tnum">{fmt.format(value)}</p>
      <p className="mt-1.5 text-[13px] text-ink-500">{sub}</p>
    </div>
  );
}

function HospitalCard({ h, origin, onSuspend, onIssued }: { h: Hospital; origin: string; onSuspend: () => void; onIssued: (i: Issued) => void }) {
  const { exec, pending } = useAction();
  const link = `${origin}/h/${h.slug}`;
  const suspended = h.status === "SUSPENDED";
  return (
    <li className={cn("rounded-2xl border bg-paper-50 p-4 sm:p-5", suspended ? "border-alert/30" : "border-line")}>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-ink-900"><a href={`/platform/h/${h.slug}`} className="hover:text-teal-700 hover:underline">{h.name}</a></h3>
            {suspended
              ? <span className="inline-flex items-center gap-1 rounded-full bg-alert-bg px-2 py-0.5 text-[12px] font-semibold text-alert"><ShieldAlert className="size-3.5" aria-hidden />Suspended</span>
              : <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[12px] font-semibold text-teal-700"><ShieldCheck className="size-3.5" aria-hidden />Active</span>}
          </div>
          <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
            <code className="token-face truncate rounded bg-paper-200 px-1.5 py-0.5 text-[13px] text-ink-700">/h/{h.slug}</code>
            <CopyButton text={link} label="Copy sign-in link" />
            <a href={`/h/${h.slug}`} target="_blank" rel="noopener" className="grid size-8 place-items-center rounded-md text-ink-500 hover:bg-paper-200 hover:text-ink-900" aria-label={`Open ${h.name} sign-in page`}><ExternalLink className="size-4" /></a>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-6 text-sm">
          <div><dt className="text-ink-500">Staff</dt><dd className="text-lg font-bold text-ink-900 tnum">{fmt.format(h.staff)}</dd></div>
          <div><dt className="text-ink-500">Patients</dt><dd className="text-lg font-bold text-ink-900 tnum">{fmt.format(h.patients)}</dd></div>
          <div><dt className="text-ink-500">Sign-ins 7d</dt><dd className="text-lg font-bold text-ink-900 tnum">{fmt.format(h.signIns7d)}</dd></div>
        </dl>
        <div className="flex items-center gap-2">
          <a href={`/platform/h/${h.slug}`} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-navy-900 px-3 text-sm font-semibold text-white hover:bg-navy-700"><BarChart3 className="size-4" aria-hidden />Usage</a>
          {suspended
            ? <Button size="sm" disabled={pending} onClick={() => exec(() => setHospitalStatusAction(h.id, "ACTIVE", ""))}>Reactivate</Button>
            : <Button size="sm" variant="ghost" className="text-alert hover:bg-alert-bg hover:text-alert" onClick={onSuspend}>Suspend</Button>}
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-400">Administrators</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {h.admins.length === 0 && <li className="text-sm text-ink-500">None. Reactivate an administrator from the hospital&apos;s settings.</li>}
          {h.admins.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-lg border border-line bg-paper-100 py-1 pl-3 pr-1 text-sm">
              <span className="font-semibold text-ink-900">{a.name}</span>
              <span className="text-ink-500">{a.email}</span>
              {a.mustChangePassword && <span className="rounded bg-warn-bg px-1.5 text-[12px] font-semibold text-warn">Not signed in yet</span>}
              <Button size="sm" variant="ghost" className="h-8 px-2" disabled={pending}
                onClick={() => { if (window.confirm(`Issue a new temporary password for ${a.name}? Their current password stops working.`)) exec(() => resetAdminPasswordAction(a.id), { onSuccess: (r) => onIssued({ title: "New temporary password", email: r.email, password: r.password, link }) }); }}>
                <KeyRound />Reset
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

function AddHospital({ onClose, onCreated, origin }: { onClose: () => void; onCreated: (r: { slug: string; name: string; adminEmail: string; password: string }) => void; origin: string }) {
  const { exec, pending, error } = useAction();
  const [name, setName] = React.useState("");
  const [slug, setSlug] = React.useState("");
  const [slugTouched, setSlugTouched] = React.useState(false);
  const shownSlug = slugTouched ? slug : slugify(name);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    exec(() => createHospitalAction({ name, slug: shownSlug, city: String(fd.get("city") ?? ""), adminName: String(fd.get("adminName") ?? ""), adminEmail: String(fd.get("adminEmail") ?? "") }), { onSuccess: onCreated });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Add a hospital" description="It starts empty and fully separate from every other hospital.">
        <form onSubmit={submit} className="grid gap-4">
          <FormError message={error} />
          <Field label="Hospital name" htmlFor="h-name"><Input id="h-name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riverside Clinic" /></Field>
          <Field label="Sign-in address" htmlFor="h-slug" hint={`${origin || ""}/h/${shownSlug || "…"}`}>
            <Input id="h-slug" required value={shownSlug} onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} className="token-face" />
          </Field>
          <Field label="Address or city" htmlFor="h-city" hint="Optional. Printed on bills; the hospital can change it."><Textarea id="h-city" name="city" className="min-h-16" /></Field>
          <div className="rounded-xl border border-line bg-paper-100 p-3.5">
            <p className="text-sm font-semibold text-ink-900">First administrator</p>
            <p className="text-[13px] text-ink-500">Gets a temporary password to hand over. They add the hospital&apos;s doctors and staff.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Full name" htmlFor="h-an"><Input id="h-an" name="adminName" required autoComplete="off" /></Field>
              <Field label="Work email" htmlFor="h-ae"><Input id="h-ae" name="adminEmail" type="email" required autoComplete="off" /></Field>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "Creating…" : "Create hospital"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SuspendDialog({ h, onClose }: { h: Hospital; onClose: () => void }) {
  const { exec, pending, error } = useAction();
  const [reason, setReason] = React.useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Suspend ${h.name}?`} description="Every member of its staff is signed out now and cannot sign in until you reactivate it. No data is deleted.">
        <form onSubmit={(e) => { e.preventDefault(); exec(() => setHospitalStatusAction(h.id, "SUSPENDED", reason), { onSuccess: onClose }); }} className="grid gap-4">
          <FormError message={error} />
          <Field label="Reason" htmlFor="s-reason" hint="Kept in the platform audit log."><Input id="s-reason" required autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Contract ended" /></Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={pending}>{pending ? "Suspending…" : "Suspend hospital"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Shows a temporary password exactly once. It is not stored anywhere readable. */
function IssuedDialog({ issued, onClose }: { issued: Issued; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={issued.title} description="Copy this now. It will not be shown again. Hand it over privately; it must be changed at first sign-in.">
        <dl className="grid gap-3">
          {issued.link && <Row label="Sign-in page" value={issued.link} />}
          <Row label="Email" value={issued.email} />
          <Row label="Temporary password" value={issued.password} secret />
        </dl>
        <DialogFooter><Button variant="primary" onClick={onClose}>Done</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  return (
    <div className="rounded-lg border border-line bg-paper-100 px-3 py-2">
      <dt className="text-[12px] font-medium text-ink-500">{label}</dt>
      <dd className="flex items-center justify-between gap-2">
        <span className={cn("min-w-0 break-all text-[15px] text-ink-900", secret && "token-face font-semibold tracking-wide")}>{value}</span>
        <CopyButton text={value} label={`Copy ${label.toLowerCase()}`} />
      </dd>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <button type="button" aria-label={label} title={label}
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); window.setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ } }}
      className="grid size-8 shrink-0 place-items-center rounded-md text-ink-500 hover:bg-paper-200 hover:text-ink-900">
      {done ? <Check className="size-4 text-teal-700" /> : <Copy className="size-4" />}
    </button>
  );
}
