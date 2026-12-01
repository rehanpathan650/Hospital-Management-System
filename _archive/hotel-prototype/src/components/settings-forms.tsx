"use client";

import * as React from "react";
import type { HotelSettings, Role } from "@prisma/client";
import { Plus, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Select } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import { saveSettingsAction, saveUserAction } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/permissions";
import { cn } from "@/lib/utils";

type U = { id: string; name: string; email: string; role: Role; active: boolean };

const pct = (bps: number) => (bps / 100).toString();

export function SettingsForms({ settings: s, users, meId }: { settings: HotelSettings; users: U[]; meId: string }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({
    name: s.name, address: s.address, phone: s.phone, email: s.email, gstin: s.gstin, timezone: s.timezone, currency: s.currency,
    checkInTime: s.checkInTime, checkOutTime: s.checkOutTime, roomTaxLow: pct(s.roomTaxLowBps), roomTaxHigh: pct(s.roomTaxHighBps),
    roomTaxThreshold: (s.roomTaxThreshold / 100).toString(), addonTax: pct(s.addonTaxBps), invoicePrefix: s.invoicePrefix,
  });
  const [editUser, setEditUser] = React.useState<U | "new" | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="grid gap-6 px-4 py-5 md:px-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <form className="flex flex-col gap-5 rounded-lg border border-line bg-ivory-50 p-5" onSubmit={(e) => { e.preventDefault(); exec(() => saveSettingsAction(f)); }}>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 font-serif text-xl">Property</legend>
          <Field label="Hotel name" htmlFor="s-n" className="sm:col-span-2"><Input id="s-n" value={f.name} onChange={set("name")} required /></Field>
          <Field label="Address" htmlFor="s-a" className="sm:col-span-2"><Input id="s-a" value={f.address} onChange={set("address")} /></Field>
          <Field label="Phone" htmlFor="s-p"><Input id="s-p" value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Email" htmlFor="s-e"><Input id="s-e" value={f.email} onChange={set("email")} /></Field>
          <Field label="GSTIN" htmlFor="s-g"><Input id="s-g" value={f.gstin} onChange={set("gstin")} /></Field>
          <Field label="Invoice prefix" htmlFor="s-ip"><Input id="s-ip" maxLength={6} value={f.invoicePrefix} onChange={set("invoicePrefix")} /></Field>
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-4">
          <legend className="mb-2 font-serif text-xl">Operations</legend>
          <Field label="Time zone" htmlFor="s-tz" className="sm:col-span-2"><Input id="s-tz" value={f.timezone} onChange={set("timezone")} /></Field>
          <Field label="Currency" htmlFor="s-c"><Select id="s-c" value={f.currency} onChange={set("currency")}><option value="INR">INR (₹)</option></Select></Field>
          <div />
          <Field label="Check-in time" htmlFor="s-ci"><Input id="s-ci" type="time" value={f.checkInTime} onChange={set("checkInTime")} /></Field>
          <Field label="Check-out time" htmlFor="s-co"><Input id="s-co" type="time" value={f.checkOutTime} onChange={set("checkOutTime")} /></Field>
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 font-serif text-xl">Taxes (GST)</legend>
          <Field label="Room tax up to threshold (%)" htmlFor="s-tl"><Input id="s-tl" inputMode="decimal" value={f.roomTaxLow} onChange={set("roomTaxLow")} /></Field>
          <Field label="Room tax above threshold (%)" htmlFor="s-th"><Input id="s-th" inputMode="decimal" value={f.roomTaxHigh} onChange={set("roomTaxHigh")} /></Field>
          <Field label="Threshold (₹ per night)" htmlFor="s-tt"><Input id="s-tt" inputMode="decimal" value={f.roomTaxThreshold} onChange={set("roomTaxThreshold")} /></Field>
          <Field label="Add-on / F&B tax (%)" htmlFor="s-ta"><Input id="s-ta" inputMode="decimal" value={f.addonTax} onChange={set("addonTax")} /></Field>
          <p className="text-xs text-ink-500 sm:col-span-2">Rates apply to charges posted after saving. Posted folio lines keep the rate they were charged at.</p>
        </fieldset>
        <FormError message={error} />
        <div className="flex justify-end"><Button type="submit" variant="primary" loading={pending}>Save settings</Button></div>
      </form>

      <section aria-labelledby="u-h" className="self-start rounded-lg border border-line bg-ivory-50 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="u-h" className="font-serif text-xl">Staff accounts</h2>
          <Button size="sm" onClick={() => setEditUser("new")}><Plus /> Add</Button>
        </div>
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id} className={cn("flex items-center gap-3 py-2", !u.active && "opacity-50")}>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{u.name}{u.id === meId ? " (you)" : ""}</div>
                <div className="truncate text-xs text-ink-500">{u.email}</div>
              </div>
              <span className="rounded-full border border-line px-2 py-0.5 text-xs">{ROLE_LABEL[u.role]}</span>
              <Button size="icon" variant="ghost" aria-label={`Edit ${u.name}`} onClick={() => setEditUser(u)}><Pencil /></Button>
            </li>
          ))}
        </ul>
      </section>
      {editUser && <UserDialog u={editUser === "new" ? null : editUser} onClose={() => setEditUser(null)} />}
    </div>
  );
}

function UserDialog({ u, onClose }: { u: U | null; onClose: () => void }) {
  const { exec, pending, error } = useAction();
  const [f, setF] = React.useState({ name: u?.name ?? "", email: u?.email ?? "", role: (u?.role ?? "FRONT_DESK") as Role, password: "", active: u?.active ?? true });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={u ? `Edit ${u.name}` : "Add staff account"}>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); exec(() => saveUserAction(u?.id ?? null, { ...f, password: f.password || undefined }), { onSuccess: onClose }); }}>
          <Field label="Name" htmlFor="u-n"><Input id="u-n" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email" htmlFor="u-e"><Input id="u-e" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Role" htmlFor="u-r">
            <Select id="u-r" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
              {(["ADMIN", "FRONT_DESK", "HOUSEKEEPING"] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </Select>
          </Field>
          <Field label={u ? "New password (leave blank to keep)" : "Password"} htmlFor="u-p"><Input id="u-p" type="password" autoComplete="new-password" minLength={8} required={!u} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-brass-500)]" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
          <FormError message={error} />
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
