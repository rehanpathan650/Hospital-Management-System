"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CalendarPlus, Footprints, Lock, Pencil, Phone } from "lucide-react";
import type { AppointmentStatus, InvoiceStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/form";
import { APPT, Chip } from "@/components/status";
import { useAction } from "@/components/use-action";
import { updatePatientAction } from "@/app/actions";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useUnsavedChanges } from "@/components/unsaved";

type P = { id: string; mrn: string; name: string; firstName: string; lastName: string; dob: string; age: number; sex: string; phone: string; email: string | null; address: string | null; bloodGroup: string | null; allergies: string[]; allergiesReviewed: boolean; emergencyName: string | null; emergencyPhone: string | null };

/** Administrative record for reception and billing: no clinical content. */
export function PatientRecord({ patient: p, canEdit, canBook, today, visits, invoices }: { patient: P; canEdit: boolean; canBook: boolean; today: string; visits: { id: string; date: string; slot: string | null; token: number; status: AppointmentStatus; doctor: string; department: string }[]; invoices: { id: string; number: string; status: InvoiceStatus; createdAt: string; balance: number; total: number }[] }) {
  const [edit, setEdit] = React.useState(false);
  const { exec, pending, error } = useAction();
  const initial = { phone: p.phone, email: p.email ?? "", address: p.address ?? "", emergencyName: p.emergencyName ?? "", emergencyPhone: p.emergencyPhone ?? "" };
  const [f, setF] = React.useState(initial);
  useUnsavedChanges("contact details", edit && JSON.stringify(f) !== JSON.stringify(initial));
  const upcoming = visits.filter((v) => v.date >= today && ["BOOKED", "CHECKED_IN", "IN_CONSULTATION"].includes(v.status)).sort((a, b) => (a.date + (a.slot ?? "")).localeCompare(b.date + (b.slot ?? "")));
  const history = visits.filter((v) => !upcoming.includes(v));
  const owed = invoices.filter((i) => i.balance > 0);
  const owedTotal = owed.reduce((t, i) => t + i.balance, 0);
  const dmy = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  const STATE: Partial<Record<AppointmentStatus, string>> = { BOOKED: "Booked", CHECKED_IN: "Waiting now", IN_CONSULTATION: "With doctor now" };
  const field = (label: string, value: React.ReactNode) => <div className="flex flex-col"><dt className="text-xs text-ink-500">{label}</dt><dd className="text-[15px]">{value}</dd></div>;

  return (
    <>
      {/* Banner: identity and allergies, as on the clinical chart */}
      <header className="border-b border-line bg-paper-50">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3 px-4 pb-3 pt-5 md:px-8">
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-sm font-semibold text-teal-700">Patient record</p>
            <h1 className="break-words text-[28px] font-bold leading-tight tracking-[-0.015em]">{p.name}</h1>
            <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              <div className="flex gap-1.5"><dt className="text-ink-500">MRN</dt><dd className="token-face">{p.mrn}</dd></div>
              <div className="flex gap-1.5"><dt className="text-ink-500">Age</dt><dd className="font-semibold">{p.age} y, {p.sex.toLowerCase()}</dd></div>
              <div className="flex gap-1.5"><dt className="text-ink-500">Born</dt><dd className="tnum">{dmy(p.dob)}</dd></div>
              {p.bloodGroup && <div className="flex gap-1.5"><dt className="text-ink-500">Blood</dt><dd className="font-semibold">{p.bloodGroup}</dd></div>}
            </dl>
          </div>
          {canBook && (
            <div className="flex flex-wrap gap-2">
              {!upcoming.some((v) => v.date === today && v.status !== "BOOKED") && <Button asChild><Link href={`/opd?walkin=1&patient=${p.id}`}><Footprints /> Add walk-in</Link></Button>}
              <Button asChild variant="primary"><Link href={`/opd?book=1&patient=${p.id}`}><CalendarPlus /> Book appointment</Link></Button>
            </div>
          )}
        </div>
        <div aria-label="Allergies" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm md:px-8", p.allergies.length ? "bg-alert text-white" : p.allergiesReviewed ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn")}>
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {p.allergies.length ? (<><span className="font-bold">Allergies</span>{p.allergies.map((x) => <span key={x} className="rounded-md bg-white/15 px-2 font-semibold leading-6">{x}</span>)}</>)
            : p.allergiesReviewed ? <span className="font-semibold">No known allergies</span>
            : <span className="font-semibold">Allergies not recorded. Ask at the next visit.</span>}
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 py-5 md:px-8 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Contact */}
        <section aria-labelledby="c-h" className="self-start rounded-xl border border-line bg-paper-50">
          <div className="flex items-center justify-between border-b border-line px-4 py-3"><h2 id="c-h" className="text-lg font-bold">Contact</h2>{canEdit && !edit && <Button size="sm" variant="secondary" onClick={() => setEdit(true)}><Pencil /> Edit</Button>}</div>
          {edit ? (
            <form className="flex flex-col gap-3 p-4" onSubmit={(e) => { e.preventDefault(); exec(() => updatePatientAction(p.id, { ...f, email: f.email })).then((r) => r.ok && setEdit(false)); }}>
              <Field label="Mobile" htmlFor="e-p"><Input id="e-p" type="tel" inputMode="tel" autoFocus value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
              <Field label="Email (optional)" htmlFor="e-e"><Input id="e-e" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
              <Field label="Address (optional)" htmlFor="e-a"><Input id="e-a" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
              <Field label="Emergency contact (optional)" htmlFor="e-en"><Input id="e-en" value={f.emergencyName} onChange={(e) => setF({ ...f, emergencyName: e.target.value })} /></Field>
              <Field label="Emergency phone (optional)" htmlFor="e-ep"><Input id="e-ep" type="tel" inputMode="tel" value={f.emergencyPhone} onChange={(e) => setF({ ...f, emergencyPhone: e.target.value })} /></Field>
              <FormError message={error} />
              <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => { setF(initial); setEdit(false); }}>Cancel</Button><Button type="submit" variant="primary" loading={pending}>Save contact details</Button></div>
            </form>
          ) : (
            <dl className="grid gap-3 p-4">
              {field("Mobile", <a href={`tel:${p.phone}`} className="tnum inline-flex items-center gap-1.5 font-semibold text-teal-700 underline-offset-4 hover:underline"><Phone className="size-4" aria-hidden />{p.phone}</a>)}
              {field("Email", p.email ? <span className="break-all">{p.email}</span> : <span className="text-ink-400">Not given</span>)}
              {field("Address", p.address ?? <span className="text-ink-400">Not given</span>)}
              {field("Emergency contact", p.emergencyName ? <>{p.emergencyName}{p.emergencyPhone && <a href={`tel:${p.emergencyPhone}`} className="tnum ml-2 text-teal-700 underline-offset-4 hover:underline">{p.emergencyPhone}</a>}</> : <span className="text-ink-400">Not given</span>)}
            </dl>
          )}
          <p className="flex items-start gap-2 border-t border-line px-4 py-3 text-xs text-ink-500"><Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />Notes, vitals and results are visible to clinical staff only.</p>
        </section>

        <div className="order-first flex min-w-0 flex-col gap-5 lg:order-none">
          {/* Upcoming / today */}
          {upcoming.length > 0 && (
            <section aria-labelledby="u-h" className="rounded-xl bg-navy-900 p-4 text-white">
              <h2 id="u-h" className="mb-2 text-sm font-semibold text-navy-300">{upcoming[0].date === today ? "Today" : "Next appointment"}</h2>
              <ul className="space-y-2">
                {upcoming.slice(0, 3).map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="token-face tnum rounded bg-white px-1.5 text-lg text-navy-900">{v.token}</span>
                    <span className="text-[17px] font-bold">{v.date === today ? "Today" : dmy(v.date)}{v.slot ? `, ${v.slot}` : ", walk-in"}</span>
                    <span className="text-navy-300">{v.doctor}, {v.department}</span>
                    <span className="ml-auto rounded bg-white/10 px-2 text-sm font-semibold">{STATE[v.status]}</span>
                  </li>
                ))}
              </ul>
              <Link href={`/opd?date=${upcoming[0].date}&open=${upcoming[0].id}`} className="mt-3 inline-block text-sm font-semibold text-teal-100 underline-offset-4 hover:underline">Open in OPD queue</Link>
            </section>
          )}

          {/* Billing */}
          {invoices.length > 0 && (
            <section aria-labelledby="b-h" className="rounded-xl border border-line bg-paper-50">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
                <h2 id="b-h" className="text-lg font-bold">Billing</h2>
                {owedTotal > 0 ? <span className="text-sm"><span className="token-face tnum text-[17px] text-alert">{formatMoney(owedTotal)}</span> outstanding on {owed.length} {owed.length === 1 ? "invoice" : "invoices"}</span> : <span className="text-sm font-semibold text-ok">Nothing outstanding</span>}
              </div>
              <ul className="divide-y divide-line">
                {invoices.map((i) => (
                  <li key={i.id}><Link href={`/billing/${i.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2.5 text-sm hover:bg-paper-100">
                    <span className="token-face">{i.number}</span>
                    <span className="tnum text-ink-500">{dmy(i.createdAt.slice(0, 10))}, total {formatMoney(i.total)}</span>
                    {i.balance > 0 ? <span className="tnum font-bold text-alert">{formatMoney(i.balance)} due</span> : i.balance < 0 ? <span className="tnum font-semibold text-ok">{formatMoney(-i.balance)} advance</span> : <span className="font-semibold text-ok">Paid</span>}
                  </Link></li>
                ))}
              </ul>
            </section>
          )}

          {/* Visit history as a timeline */}
          <section aria-labelledby="v-h" className="rounded-xl border border-line bg-paper-50">
            <h2 id="v-h" className="border-b border-line px-4 py-3 text-lg font-bold">Visit history <span className="tnum text-sm font-normal text-ink-500">{history.length}</span></h2>
            {history.length === 0 ? <p className="px-4 py-6 text-sm text-ink-500">No past visits yet.</p> : (
              <ol className="relative px-4 py-3">
                <span aria-hidden className="absolute bottom-5 left-[29px] top-5 w-0.5 bg-line" />
                {history.map((v) => (
                  <li key={v.id} className="relative flex flex-wrap items-center gap-x-4 gap-y-1 py-2 pl-9">
                    <span aria-hidden className={cn("absolute left-[9px] top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-paper-50", v.status === "COMPLETED" ? "bg-ok" : v.status === "CANCELLED" || v.status === "NO_SHOW" ? "bg-ink-400" : "bg-navy-700")} />
                    <span className="tnum w-32 font-semibold">{dmy(v.date)}</span>
                    <span className="min-w-0 flex-1 truncate">{v.doctor} <span className="text-ink-500">{v.department}</span></span>
                    <span className="tnum text-sm text-ink-500">{v.slot ?? "Walk-in"}, token {v.token}</span>
                    <Chip s={APPT[v.status]} />
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
