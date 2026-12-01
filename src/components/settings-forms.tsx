"use client";

import * as React from "react";
import type { Role } from "@prisma/client";
import { Pencil, Plus, Search } from "lucide-react";
import { useUnsavedChanges } from "@/components/unsaved";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import { saveSettingsAction, saveUserAction } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/permissions";
import { cn } from "@/lib/utils";

type S = { name: string; address: string; phone: string; email: string; gstin: string; registrationNo: string; timezone: string; currency: string; invoicePrefix: string; receiptPrefix: string };
type DoctorProfile = { department: string; room: string; fee: string; qualification: string };
type U = { id: string; name: string; email: string; role: Role; active: boolean; doctor: DoctorProfile | null };
type Issued = { email: string; name: string; password: string };
const ROLES: Role[] = ["ADMIN", "RECEPTIONIST", "DOCTOR", "NURSE", "LAB_TECH", "PHARMACIST", "BILLING"];

export function SettingsForms({ settings, users, meId, lastSignIn, timezone, departments }: { settings: S; users: U[]; meId: string; lastSignIn: Record<string, string | null>; timezone: string; departments: string[] }) {
  const [issued, setIssued] = React.useState<Issued | null>(null);
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState(settings);
  const [saved, setSaved] = React.useState(settings);
  const [edit, setEdit] = React.useState<U | "new" | null>(null);
  const [q, setQ] = React.useState("");
  const [role, setRole] = React.useState<Role | "">("");
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  useUnsavedChanges("facility settings", dirty);
  const set = (k: keyof S) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const fmt = React.useMemo(() => new Intl.DateTimeFormat("en-IN", { timeZone: timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), [timezone]);
  const term = q.trim().toLowerCase();
  const shown = users.filter((u) => (!role || u.role === role) && (!term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term)));
  const active = users.filter((u) => u.active).length;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 px-4 py-5 md:px-8 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      {/* Staff accounts: the everyday admin task */}
      <section aria-labelledby="u-h" className="min-w-0 self-start rounded-xl border border-line bg-paper-50">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <h2 id="u-h" className="text-lg font-bold">Staff accounts <span className="tnum text-sm font-normal text-ink-500">{active} active of {users.length}</span></h2>
          <Button variant="primary" size="sm" className="ml-auto" onClick={() => setEdit("new")}><Plus /> Add staff</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <div className="relative min-w-0 flex-1 basis-48">
            <Search className="pointer-events-none absolute left-2.5 top-3 size-4 text-ink-400" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" aria-label="Search staff" className="pl-8" />
          </div>
          <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as Role | "")} className="w-44"><option value="">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>
        </div>
        {shown.length === 0 ? <p className="px-4 py-8 text-center text-sm text-ink-500">No staff match. Clear the search or add a new account.</p> : ROLES.filter((r) => shown.some((u) => u.role === r)).map((r) => (
          <div key={r}>
            <h3 className="bg-paper-100 px-4 py-1.5 text-sm font-bold text-ink-700">{ROLE_LABEL[r]} <span className="tnum font-normal text-ink-500">{shown.filter((u) => u.role === r).length}</span></h3>
            <ul className="divide-y divide-line">
              {shown.filter((u) => u.role === r).map((u) => (
                <li key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold", u.active ? "bg-navy-900 text-white" : "bg-paper-200 text-ink-500")} aria-hidden>{initials(u.name)}</span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate font-semibold", !u.active && "text-ink-500")}>{u.name}{u.id === meId && <span className="font-normal text-ink-500"> (you)</span>}{!u.active && <span className="ml-2 rounded bg-paper-200 px-1.5 text-xs font-bold text-ink-700">Deactivated</span>}</p>
                    <p className="truncate text-sm text-ink-500">{u.email}</p>
                  </div>
                  <span className="hidden text-right text-xs text-ink-500 sm:block">Last sign-in<span className="tnum block text-sm text-ink-700">{lastSignIn[u.id] ? fmt.format(new Date(lastSignIn[u.id]!)) : "Never"}</span></span>
                  <Button size="icon" variant="ghost" aria-label={`Edit ${u.name}`} onClick={() => setEdit(u)}><Pencil /></Button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* Facility details: rarely changed, grouped by what they affect */}
      <form className="min-w-0 self-start rounded-xl border border-line bg-paper-50" onSubmit={(e) => { e.preventDefault(); exec(() => saveSettingsAction(f), { onSuccess: () => setSaved(f) }); }}>
        <h2 className="border-b border-line px-4 py-3 text-lg font-bold">Facility details</h2>
        <fieldset className="grid gap-3 border-b border-line px-4 py-4 sm:grid-cols-2">
          <legend className="sr-only">Identity</legend>
          <p className="text-sm font-bold text-ink-700 sm:col-span-2">Shown on invoices, receipts and the sign-in page</p>
          <Field label="Facility name" htmlFor="s-n" className="sm:col-span-2"><Input id="s-n" required value={f.name} onChange={set("name")} /></Field>
          <Field label="Address" htmlFor="s-a" className="sm:col-span-2"><Input id="s-a" value={f.address} onChange={set("address")} /></Field>
          <Field label="Phone" htmlFor="s-p"><Input id="s-p" value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Email" htmlFor="s-e"><Input id="s-e" value={f.email} onChange={set("email")} /></Field>
        </fieldset>
        <fieldset className="grid gap-3 border-b border-line px-4 py-4 sm:grid-cols-2">
          <legend className="sr-only">Registration and tax</legend>
          <p className="text-sm font-bold text-ink-700 sm:col-span-2">Registration and tax</p>
          <Field label="GSTIN" htmlFor="s-g"><Input id="s-g" value={f.gstin} onChange={set("gstin")} className="token-face" /></Field>
          <Field label="Registration no." htmlFor="s-r"><Input id="s-r" value={f.registrationNo} onChange={set("registrationNo")} className="token-face" /></Field>
        </fieldset>
        <fieldset className="grid gap-3 border-b border-line px-4 py-4 sm:grid-cols-2">
          <legend className="sr-only">Numbering and locale</legend>
          <p className="text-sm font-bold text-ink-700 sm:col-span-2">Numbering and locale</p>
          <Field label="Invoice prefix" htmlFor="s-ip" hint={`Invoices look like ${f.invoicePrefix || "INV"}-5024`}><Input id="s-ip" maxLength={6} value={f.invoicePrefix} onChange={set("invoicePrefix")} className="token-face" /></Field>
          <Field label="Receipt prefix" htmlFor="s-rp" hint={`Receipts look like ${f.receiptPrefix || "RCP"}-8013`}><Input id="s-rp" maxLength={6} value={f.receiptPrefix} onChange={set("receiptPrefix")} className="token-face" /></Field>
          <Field label="Time zone" htmlFor="s-tz" hint="Sets the hospital's 'today' for queues, billing and the audit trail"><Input id="s-tz" value={f.timezone} onChange={set("timezone")} /></Field>
          <Field label="Currency" htmlFor="s-c"><Select id="s-c" value={f.currency} onChange={set("currency")}><option value="INR">INR (₹)</option></Select></Field>
        </fieldset>
        <div className="flex flex-wrap items-center justify-end gap-3 px-4 py-3">
          <div className="w-full"><FormError message={error} /></div>
          {dirty ? <span className="mr-auto text-sm font-semibold text-warn" aria-live="polite">Unsaved changes</span> : <span className="mr-auto text-sm text-ink-500" aria-live="polite">All changes saved</span>}
          {dirty && <Button type="button" variant="ghost" onClick={() => setF(saved)}>Discard</Button>}
          <Button type="submit" variant="primary" loading={pending} disabled={!dirty}>Save settings</Button>
        </div>
      </form>
      {edit && <UserDialog u={edit === "new" ? null : edit} departments={departments} onClose={() => setEdit(null)} onIssued={setIssued} />}
      {issued && <IssuedPassword issued={issued} onClose={() => setIssued(null)} />}
    </div>
  );
}

const initials = (name: string) => name.replace(/^Dr\.?\s*/, "").split(" ").map((p) => p[0]).slice(0, 2).join("");

function UserDialog({ u, departments, onClose, onIssued }: { u: U | null; departments: string[]; onClose: () => void; onIssued: (i: Issued) => void }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ name: u?.name ?? "", email: u?.email ?? "", role: (u?.role ?? "RECEPTIONIST") as Role, active: u?.active ?? true, resetPassword: false });
  const [d, setD] = React.useState<DoctorProfile>(u?.doctor ?? { department: departments[0] ?? "", room: "", fee: "", qualification: "" });
  const isDoctor = f.role === "DOCTOR";
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    exec(() => saveUserAction(u?.id ?? null, { ...f, doctor: isDoctor ? d : undefined }), { onSuccess: (r) => { onClose(); if (r) onIssued(r); } });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={u ? `Edit ${u.name}` : "Add staff account"} description={u ? undefined : "Each person gets their own sign-in. A temporary password is created for you to hand over."}>
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <Field label="Full name" htmlFor="u-n"><Input id="u-n" required autoFocus={!u} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={isDoctor ? "Dr. First Last" : undefined} /></Field>
          <Field label="Work email" htmlFor="u-e" hint="Used to sign in. One account per email."><Input id="u-e" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="off" /></Field>
          <Field label="Role" htmlFor="u-r"><Select id="u-r" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Field>
          {isDoctor && (
            <fieldset className="grid gap-3 rounded-xl border border-line bg-paper-100 p-3.5 sm:grid-cols-2">
              <legend className="px-1 text-sm font-semibold text-ink-900">Doctor profile</legend>
              <Field label="Department" htmlFor="u-dep" hint="Pick one or type a new department." className="sm:col-span-2">
                <Input id="u-dep" list="u-dep-list" required value={d.department} onChange={(e) => setD({ ...d, department: e.target.value })} />
                <datalist id="u-dep-list">{departments.map((x) => <option key={x} value={x} />)}</datalist>
              </Field>
              <Field label="Consulting room" htmlFor="u-room"><Input id="u-room" required value={d.room} onChange={(e) => setD({ ...d, room: e.target.value })} placeholder="OPD 3" /></Field>
              <Field label="Consultation fee (₹)" htmlFor="u-fee"><Input id="u-fee" required inputMode="decimal" value={d.fee} onChange={(e) => setD({ ...d, fee: e.target.value })} placeholder="500" /></Field>
              <Field label="Qualifications" htmlFor="u-q" className="sm:col-span-2"><Input id="u-q" value={d.qualification} onChange={(e) => setD({ ...d, qualification: e.target.value })} placeholder="MBBS, MD" /></Field>
              {!u?.doctor && <p className="text-[13px] text-ink-500 sm:col-span-2">Bookable Monday to Saturday, 09:00 to 17:00, in 15-minute slots.</p>}
            </fieldset>
          )}
          {u && (
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-teal-600)]" checked={f.resetPassword} onChange={(e) => setF({ ...f, resetPassword: e.target.checked })} /> Issue a new temporary password (signs them out)</label>
          )}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-teal-600)]" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
          <FormError message={error} />
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>{u ? "Save" : "Create account"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Shows a temporary password exactly once. */
function IssuedPassword({ issued, onClose }: { issued: Issued; onClose: () => void }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Temporary password for ${issued.name}`} description="Copy it now. It will not be shown again. Hand it over privately; they choose their own at first sign-in.">
        <div className="rounded-lg border border-line bg-paper-100 px-3 py-2.5">
          <p className="text-[12px] font-medium text-ink-500">{issued.email}</p>
          <p className="token-face mt-0.5 break-all text-lg font-semibold tracking-wide text-ink-900">{issued.password}</p>
        </div>
        <DialogFooter>
          <Button type="button" onClick={async () => { try { await navigator.clipboard.writeText(issued.password); setCopied(true); } catch { /* clipboard blocked */ } }}>{copied ? "Copied" : "Copy password"}</Button>
          <Button type="button" variant="primary" onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
