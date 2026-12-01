"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/form";
import { useAction } from "@/components/use-action";
import { saveGuestAction } from "@/app/actions";

type G = { id: string; firstName: string; lastName: string; phone: string; email: string; idType: string; idNumber: string; address: string; nationality: string; notes: string; vip: boolean };

export function GuestEditor({ guest, canEdit }: { guest: G; canEdit: boolean }) {
  const [f, setF] = React.useState(guest);
  const { exec, pending, error } = useAction();
  const dirty = JSON.stringify(f) !== JSON.stringify(guest);
  const set = (k: keyof G) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <form
      className="flex flex-col gap-3 self-start rounded-lg border border-line bg-ivory-50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const { id, ...data } = f;
        exec(() => saveGuestAction(id, { ...data, idType: data.idType || undefined, idNumber: data.idNumber || undefined, address: data.address || undefined }));
      }}
    >
      <h2 className="font-serif text-xl">Contact & notes</h2>
      <fieldset disabled={!canEdit} className="grid grid-cols-2 gap-3">
        <Field label="First name" htmlFor="g-f"><Input id="g-f" value={f.firstName} onChange={set("firstName")} required /></Field>
        <Field label="Last name" htmlFor="g-l"><Input id="g-l" value={f.lastName} onChange={set("lastName")} /></Field>
        <Field label="Phone" htmlFor="g-p"><Input id="g-p" type="tel" value={f.phone} onChange={set("phone")} required /></Field>
        <Field label="Email" htmlFor="g-e"><Input id="g-e" type="email" value={f.email} onChange={set("email")} /></Field>
        <Field label="ID type" htmlFor="g-it">
          <Select id="g-it" value={f.idType} onChange={set("idType")}>
            <option value="">—</option>
            {["Aadhaar", "Passport", "Driving licence", "Voter ID", "PAN"].map((x) => <option key={x}>{x}</option>)}
          </Select>
        </Field>
        <Field label="ID number" htmlFor="g-in"><Input id="g-in" value={f.idNumber} onChange={set("idNumber")} /></Field>
        <Field label="Address" htmlFor="g-a" className="col-span-2"><Input id="g-a" value={f.address} onChange={set("address")} /></Field>
        <Field label="Nationality" htmlFor="g-n"><Input id="g-n" value={f.nationality} onChange={set("nationality")} /></Field>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" className="size-4 accent-[var(--color-brass-500)]" checked={f.vip} onChange={(e) => setF({ ...f, vip: e.target.checked })} /> VIP guest</label>
        <Field label="Staff notes" htmlFor="g-notes" className="col-span-2" hint="Visible to front desk on every reservation."><Textarea id="g-notes" value={f.notes} onChange={set("notes")} /></Field>
      </fieldset>
      <FormError message={error} />
      {canEdit && (
        <div className="flex justify-end gap-2">
          {dirty && <Button type="button" variant="ghost" onClick={() => setF(guest)}>Reset</Button>}
          <Button type="submit" variant="primary" loading={pending} disabled={!dirty}>Save guest</Button>
        </div>
      )}
    </form>
  );
}
