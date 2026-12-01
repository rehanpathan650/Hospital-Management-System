import { Database, Eye, KeyRound, Lock, LogOut, ScrollText, ServerCog, ShieldCheck } from "lucide-react";
import { PRODUCT } from "@/lib/hospitals";
import { CtaBand, PageHero, SiteFooter } from "@/components/site/chrome";

export const metadata = { title: "Security", description: `How ${PRODUCT} keeps each hospital's records private.` };

const LAYERS = [
  [Database, "Separate by design", "Every record carries its hospital. Each query is limited to the signed-in person's hospital automatically, and refuses to run if none is known."],
  [ServerCog, "Enforced by the database", "PostgreSQL itself rejects any record that does not belong to a hospital, so a bug in one screen cannot leak across hospitals."],
  [Eye, "Least access", "Seven roles. Reception never sees notes, billing never sees diagnoses, lab and pharmacy see names and MRNs only. Checked on the server, every time."],
  [KeyRound, "Personal sign-ins", "No shared logins. Temporary passwords must be replaced at first sign-in, and repeated failures lock the account for a while."],
  [LogOut, "Sessions that end", "Idle sessions expire. Changing a password signs out other devices, and suspending a hospital signs out all of its staff at once."],
  [ScrollText, "Complete audit trail", "Sign-ins, changes and refused attempts are recorded with who and when, without copying clinical details into the log."],
] as const;

export default function SecurityPage() {
  return (
    <div className="min-h-dvh bg-paper-50 text-ink-900">
      <PageHero active="/security" eyebrow="Security" title={<>Private by design, <span className="text-teal-100">not by policy.</span></>} body="Your patients' records belong to your hospital. Not to other hospitals on the platform, and not to us: the platform owner sees counts, never records." />

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-24">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LAYERS.map(([Icon, title, body], i) => (
            <li key={title} className="relative overflow-hidden rounded-2xl border border-line bg-paper-50 p-6">
              <span aria-hidden className="absolute right-4 top-3 font-display text-[44px] leading-none text-paper-200">0{i + 1}</span>
              <Icon className="size-6 text-teal-700" aria-hidden />
              <h2 className="mt-4 text-lg font-bold">{title}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-500">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-paper-100">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 sm:py-24 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-[40px] leading-none sm:text-[52px]">In transit and at rest</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-ink-500">Every connection is HTTPS only, with strict browser security headers: no framing by other sites, and only our own scripts allowed to run. Data is stored in managed PostgreSQL with encryption at rest and point-in-time backups.</p>
          </div>
          <ul className="grid gap-3 self-center">
            {["HTTPS everywhere, with HSTS", "Content Security Policy with per-request nonces", "Passwords hashed with bcrypt, never stored or logged", "Payments and dispensing protected against double submission"].map((t) => (
              <li key={t} className="flex items-center gap-3 rounded-xl bg-paper-50 px-4 py-3 text-[15px] ring-1 ring-line"><ShieldCheck className="size-5 shrink-0 text-teal-700" aria-hidden />{t}</li>
            ))}
            <li className="flex items-center gap-3 rounded-xl bg-paper-50 px-4 py-3 text-[15px] ring-1 ring-line"><Lock className="size-5 shrink-0 text-teal-700" aria-hidden />Sign-in throttling shared across all servers</li>
          </ul>
        </div>
      </section>
      <CtaBand />
      <SiteFooter />
    </div>
  );
}
