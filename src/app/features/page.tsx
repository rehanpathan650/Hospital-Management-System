import { BedDouble, CalendarClock, ClipboardList, FlaskConical, MonitorPlay, Pill, Printer, ReceiptIndianRupee, ScrollText, Search, Stethoscope, Users } from "lucide-react";
import { PRODUCT } from "@/lib/hospitals";
import { CtaBand, PageHero, SiteFooter } from "@/components/site/chrome";

export const metadata = { title: "Features", description: `Everything ${PRODUCT} does, from the front desk to discharge.` };

const GROUPS = [
  {
    name: "Front desk", lead: "Every visit starts here, without the queue at the counter.",
    items: [
      [Search, "Search before you register", "Name, MRN or any part of a phone number. Possible duplicates are shown before a new record is made."],
      [CalendarClock, "Slots and walk-ins", "Doctors' timetables become bookable slots. Two desks can never book the same slot."],
      [MonitorPlay, "Waiting-room display", "A TV board calls the next token. It shows token numbers and rooms, never names."],
    ],
  },
  {
    name: "Clinical", lead: "The patient's story in one place, written once.",
    items: [
      [Stethoscope, "Patient chart", "Allergies first, then vitals, notes, results and prescriptions, on desktop or a phone."],
      [ClipboardList, "Signed notes", "Notes lock when signed. Changes are amendments with a reason, and the original stays."],
      [FlaskConical, "Lab orders and results", "From order to collection to verified result, with high and low values flagged."],
    ],
  },
  {
    name: "Inpatient", lead: "A bed board the whole ward trusts.",
    items: [
      [BedDouble, "Admit, transfer, discharge", "One patient per bed, enforced. Transfers keep the full history of where a patient was."],
      [Users, "Handoffs", "Released beds go to cleaning with a task, so the next admission never waits on a phone call."],
      [Pill, "Pharmacy", "Dispense against the prescription from the batch that expires first. Low stock and expiry warnings."],
    ],
  },
  {
    name: "Money and records", lead: "Bills that are right the first time.",
    items: [
      [ReceiptIndianRupee, "Automatic charges", "Consultations, tests, medicines and bed days post to the bill as they happen, with GST per line."],
      [Printer, "Clean prints", "A4 invoices and receipts with the amount in words, ready to hand over."],
      [ScrollText, "Audit trail", "Who did what and when, including refused attempts, without copying clinical details into logs."],
    ],
  },
] as const;

export default function FeaturesPage() {
  return (
    <div className="min-h-dvh bg-paper-50 text-ink-900">
      <PageHero active="/features" eyebrow="Features" title={<>From the front desk <span className="text-teal-100">to discharge.</span></>} body="One record per patient, shared by the people treating them. Every screen is built for the person using it: fast at the counter, calm at the bedside." />
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-24">
        {GROUPS.map((g, gi) => (
          <section key={g.name} className={gi ? "mt-20" : ""}>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div>
                <p className="font-display text-[22px] text-teal-700">0{gi + 1}</p>
                <h2 className="mt-1 font-display text-[40px] leading-none">{g.name}</h2>
                <p className="mt-3 text-[16px] text-ink-500">{g.lead}</p>
              </div>
              <ul className="grid gap-4 sm:grid-cols-3 lg:grid-cols-3">
                {g.items.map(([Icon, title, body]) => (
                  <li key={title} className="rounded-2xl border border-line bg-paper-50 p-5 transition-shadow hover:shadow-[0_18px_40px_-24px_rgba(8,18,33,0.45)]">
                    <span className="grid size-10 place-items-center rounded-xl bg-navy-900 text-teal-100"><Icon className="size-5" aria-hidden /></span>
                    <h3 className="mt-4 font-bold">{title}</h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-ink-500">{body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ))}
      </div>
      <CtaBand />
      <SiteFooter />
    </div>
  );
}
