import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PRODUCT } from "@/lib/hospitals";
import { Mark } from "@/app/login/login-screen";

const NAV = [
  { href: "/features", label: "Features" },
  { href: "/security", label: "Security" },
  { href: "/pricing", label: "Pricing" },
];
export const SALES = process.env.NEXT_PUBLIC_SALES_EMAIL;

/** Marketing header. `dark` sits on a navy hero; otherwise a light, blurred bar. */
export function SiteHeader({ dark, active }: { dark?: boolean; active?: string }) {
  return (
    <header className={dark ? "relative z-20" : "sticky top-0 z-20 border-b border-line bg-paper-50/85 backdrop-blur-md"}>
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-8" aria-label="Main">
        <Link href="/" className={`flex items-center gap-2.5 ${dark ? "text-white" : "text-ink-900"}`}><Mark /><span className="text-[17px] font-bold tracking-tight">{PRODUCT}</span></Link>
        <div className="flex items-center gap-0.5 text-sm sm:gap-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active === n.href ? "page" : undefined}
              className={`hidden rounded-md px-3 py-2 font-medium sm:inline ${dark ? "text-white/75 hover:text-white" : "text-ink-500 hover:text-ink-900"} aria-[current=page]:font-bold ${dark ? "aria-[current=page]:text-white" : "aria-[current=page]:text-ink-900"}`}>{n.label}</Link>
          ))}
          <Link href="/login" className={`ml-1 inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 font-semibold ${dark ? "bg-white text-navy-950 hover:bg-teal-50" : "bg-navy-900 text-white hover:bg-navy-700"}`}>Sign in<ArrowRight className="size-3.5" aria-hidden /></Link>
        </div>
      </nav>
      {/* Phones: the section links as a scrollable row */}
      <div className={`flex gap-1 overflow-x-auto px-4 pb-3 text-sm sm:hidden ${dark ? "text-white/80" : "text-ink-700"}`}>
        {NAV.map((n) => <Link key={n.href} href={n.href} className={`shrink-0 rounded-full px-3 py-1 ring-1 ${dark ? "ring-white/20" : "ring-line"}`}>{n.label}</Link>)}
      </div>
    </header>
  );
}

/** Dark sub-page hero with the shared header on top. */
export function PageHero({ eyebrow, title, body, active }: { eyebrow: string; title: React.ReactNode; body: string; active: string }) {
  return (
    <div className="relative overflow-hidden bg-navy-950 text-white">
      <div aria-hidden className="animate-glow pointer-events-none absolute -right-40 -top-56 size-[700px] rounded-full bg-teal-500/25 blur-[120px]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
      <SiteHeader dark active={active} />
      <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-8 sm:pb-24 sm:pt-14">
        <p className="animate-rise text-sm font-bold uppercase tracking-[0.14em] text-teal-100">{eyebrow}</p>
        <h1 className="animate-rise mt-4 max-w-3xl font-display text-[46px] leading-[0.98] [animation-delay:80ms] sm:text-[68px]">{title}</h1>
        <p className="animate-rise mt-5 max-w-2xl text-[17px] leading-relaxed text-white/70 [animation-delay:160ms]">{body}</p>
      </div>
    </div>
  );
}

export function CtaBand() {
  return (
    <section className="bg-paper-50 px-4 py-16 sm:px-8 sm:py-24">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] bg-navy-950 px-6 py-12 text-white sm:px-12 sm:py-16">
        <div aria-hidden className="animate-glow absolute -right-24 -top-32 size-[480px] rounded-full bg-teal-500/30 blur-[100px]" />
        <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-[40px] leading-none sm:text-[54px]">Run a calmer hospital.</h2>
            <p className="mt-3 max-w-lg text-[16px] text-white/70">Your hospital gets its own sign-in page and administrator on day one. Your team adds the rest.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {SALES && <a href={`mailto:${SALES}?subject=${encodeURIComponent(`${PRODUCT} demo`)}`} className="inline-flex h-12 items-center rounded-lg bg-teal-500 px-5 font-bold text-navy-950 hover:bg-teal-100">Book a demo</a>}
            <Link href="/pricing" className="inline-flex h-12 items-center rounded-lg px-5 font-semibold ring-1 ring-white/25 hover:bg-white/10">See plans</Link>
            <Link href="/login" className="inline-flex h-12 items-center gap-2 rounded-lg bg-white px-5 font-bold text-navy-950 hover:bg-teal-50">Sign in<ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper-100">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-[1.5fr_1fr_1fr] sm:px-8">
        <div>
          <Link href="/" className="flex items-center gap-2.5 text-ink-900"><Mark /><span className="font-bold">{PRODUCT}</span></Link>
          <p className="mt-3 max-w-xs text-sm text-ink-500">The operating system for community hospitals. Every hospital runs on its own, privately.</p>
        </div>
        <div>
          <p className="text-sm font-bold text-ink-900">Product</p>
          <ul className="mt-3 grid gap-2 text-sm text-ink-500">
            {NAV.map((n) => <li key={n.href}><Link href={n.href} className="hover:text-ink-900">{n.label}</Link></li>)}
          </ul>
        </div>
        <div>
          <p className="text-sm font-bold text-ink-900">Staff</p>
          <ul className="mt-3 grid gap-2 text-sm text-ink-500">
            <li><Link href="/login" className="hover:text-ink-900">Sign in</Link></li>
            <li className="text-ink-400">Your hospital&apos;s own page: /h/your-hospital</li>
          </ul>
        </div>
      </div>
      <p className="border-t border-line px-4 py-5 text-center text-[13px] text-ink-400">© {new Date().getFullYear()} {PRODUCT}. Sample data shown on this site is fictional.</p>
    </footer>
  );
}
