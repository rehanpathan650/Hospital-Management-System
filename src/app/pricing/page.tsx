import Link from "next/link";
import { Check } from "lucide-react";
import { PRODUCT } from "@/lib/hospitals";
import { CtaBand, PageHero, SALES, SiteFooter } from "@/components/site/chrome";

export const metadata = { title: "Pricing", description: `${PRODUCT} plans for clinics, hospitals and groups.` };

const PLANS: { name: string; who: string; featured?: boolean; points: string[] }[] = [
  { name: "Clinic", who: "OPD-only clinics", points: ["Registration and OPD tokens", "Patient chart and prescriptions", "Billing with GST and receipts", "Waiting-room display", "Up to 15 staff accounts"] },
  { name: "Hospital", who: "Hospitals with wards", featured: true, points: ["Everything in Clinic", "Wards, beds and admissions", "Laboratory and pharmacy", "Unlimited staff accounts", "Priority onboarding"] },
  { name: "Group", who: "Several hospitals", points: ["Everything in Hospital", "Its own sign-in page per site", "Each site fully separate", "Help moving your records", "Named support contact"] },
];

export default function PricingPage() {
  const contact = SALES ? `mailto:${SALES}?subject=${encodeURIComponent(`${PRODUCT} pricing`)}` : "/login";
  return (
    <div className="min-h-dvh bg-paper-50 text-ink-900">
      <PageHero active="/pricing" eyebrow="Pricing" title={<>Priced per hospital, <span className="text-teal-100">not per click.</span></>} body="One monthly price per hospital, sized to how you work. No setup fee, no per-patient charges, and every plan includes every security feature." />
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-8 sm:py-24">
        <ul className="grid gap-5 lg:grid-cols-3">
          {PLANS.map((p) => (
            <li key={p.name} className={p.featured ? "relative rounded-3xl bg-navy-950 p-7 text-white shadow-[0_40px_90px_-40px_rgba(8,18,33,0.8)] lg:-my-4 lg:py-11" : "rounded-3xl border border-line bg-paper-50 p-7"}>
              {p.featured && <span className="absolute right-6 top-6 rounded-full bg-teal-500 px-2.5 py-0.5 text-[12px] font-bold text-navy-950">Recommended</span>}
              <h2 className="font-display text-[36px] leading-none">{p.name}</h2>
              <p className={p.featured ? "mt-2 text-white/65" : "mt-2 text-ink-500"}>{p.who}</p>
              <p className={`mt-6 text-[15px] font-semibold ${p.featured ? "text-teal-100" : "text-teal-700"}`}>Quote based on size</p>
              <ul className="mt-6 grid gap-3">
                {p.points.map((t) => (
                  <li key={t} className="flex gap-3 text-[15px]"><Check className={`mt-0.5 size-4 shrink-0 ${p.featured ? "text-teal-100" : "text-teal-700"}`} aria-hidden />{t}</li>
                ))}
              </ul>
              <a href={contact} className={`mt-8 inline-flex h-11 w-full items-center justify-center rounded-lg font-bold ${p.featured ? "bg-teal-500 text-navy-950 hover:bg-teal-100" : "bg-navy-900 text-white hover:bg-navy-700"}`}>
                {SALES ? "Get a quote" : "Sign in"}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-10 text-center text-sm text-ink-500">Every plan: your own sign-in page, unlimited patients, daily backups, and no lock-in. <Link href="/security" className="font-semibold text-teal-700 hover:underline">How we protect your data</Link></p>
      </section>
      <CtaBand />
      <SiteFooter />
    </div>
  );
}
