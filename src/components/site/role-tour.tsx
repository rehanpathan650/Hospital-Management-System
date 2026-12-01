"use client";

import * as React from "react";
import { Check } from "lucide-react";

/** "What each role sees": tabs with a small, fictional screen for each role. */
const ROLES = [
  {
    id: "reception", label: "Reception", title: "Find or register a patient in seconds",
    points: ["Search by name, MRN or phone before registering", "Book a slot or add a walk-in with a token", "Take payments and print receipts"],
    screen: { head: "Front desk · today", rows: [["Aarav D.", "Token 14 · OPD 3", "Checked in"], ["Fatima S.", "Booked 11:45", "Arriving"], ["New patient", "Duplicate check passed", "Registered"]] },
  },
  {
    id: "doctor", label: "Doctor", title: "The whole patient on one screen",
    points: ["Allergies and vitals at the top, always", "Sign notes; amendments keep the original", "Order labs and prescribe in two clicks"],
    screen: { head: "OPD 3 · Dr. Iyer", rows: [["Allergy", "Penicillin", "Flagged"], ["BP 128/82", "Pulse 78", "Recorded 10:08"], ["CBC ordered", "Paracetamol 500 mg", "Signed"]] },
  },
  {
    id: "nurse", label: "Nurse", title: "A live board of every bed",
    points: ["Admit, transfer and discharge without double-booking", "Cleaning handoffs so beds come back fast", "Vitals from a phone at the bedside"],
    screen: { head: "General ward · 1st floor", rows: [["GW-12", "Ready", "Cleaned 2 min ago"], ["GW-14", "Occupied", "Day 3"], ["GW-15", "Cleaning", "Handoff open"]] },
  },
  {
    id: "lab", label: "Lab and pharmacy", title: "Queues that move themselves",
    points: ["Orders arrive from the doctor, ready to collect", "Results flagged high or low, verified once", "Dispense from the right batch, expiry first"],
    screen: { head: "Lab queue", rows: [["CBC", "Collected 10:50", "Processing"], ["HbA1c", "Result 6.1 %", "Flag: high"], ["Paracetamol", "Batch PCM2409", "Dispensed"]] },
  },
  {
    id: "billing", label: "Billing", title: "Bills that add themselves up",
    points: ["Consultations, labs and medicines post automatically", "GST worked out per line", "A double tap never charges twice"],
    screen: { head: "Invoice INV-5012", rows: [["Consultation", "₹500.00", "Posted"], ["Lab: CBC", "₹350.00", "Posted"], ["Paid by UPI", "₹850.00", "Receipt sent"]] },
  },
] as const;

export function RoleTour() {
  const [active, setActive] = React.useState<string>(ROLES[0].id);
  const r = ROLES.find((x) => x.id === active)!;
  return (
    <div>
      <div role="tablist" aria-label="Roles" className="flex gap-2 overflow-x-auto pb-1">
        {ROLES.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === active} aria-controls={`role-${x.id}`} id={`tab-${x.id}`} onClick={() => setActive(x.id)}
            className="shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-ink-500 ring-1 ring-line transition-colors hover:text-ink-900 aria-selected:bg-navy-900 aria-selected:text-white aria-selected:ring-navy-900">
            {x.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`role-${r.id}`} aria-labelledby={`tab-${r.id}`} key={r.id} className="animate-rise mt-8 grid items-center gap-10 lg:grid-cols-2">
        <div>
          <h3 className="font-display text-[34px] leading-tight text-ink-900 sm:text-[42px]">{r.title}</h3>
          <ul className="mt-6 grid gap-3">
            {r.points.map((p) => <li key={p} className="flex gap-3 text-[16px] text-ink-700"><span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700"><Check className="size-3.5" aria-hidden /></span>{p}</li>)}
          </ul>
        </div>
        <div className="rounded-3xl bg-navy-950 p-3 shadow-[0_40px_90px_-40px_rgba(8,18,33,0.7)]" aria-label={`${r.label} screen with fictional data`} role="img">
          <div className="overflow-hidden rounded-2xl bg-navy-900 ring-1 ring-white/10">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
              <span className="text-sm font-semibold">{r.screen.head}</span>
              <span className="flex gap-1.5"><span className="size-2 rounded-full bg-white/20" /><span className="size-2 rounded-full bg-white/20" /><span className="size-2 rounded-full bg-teal-500" /></span>
            </div>
            <ul className="divide-y divide-white/10">
              {r.screen.rows.map(([a, b, c], i) => (
                <li key={a} className="animate-rise flex items-center justify-between gap-3 px-4 py-3.5" style={{ animationDelay: `${i * 90}ms` }}>
                  <div className="min-w-0"><p className="truncate font-semibold text-white">{a}</p><p className="truncate text-[13px] text-white/55">{b}</p></div>
                  <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-teal-100">{c}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
