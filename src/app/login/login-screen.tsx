import Link from "next/link";
import { ArrowLeft, BedDouble, FlaskConical, KeyRound, Lock, ScrollText, ShieldCheck } from "lucide-react";
import { LoginForm } from "./login-form";

/**
 * Sign-in. Left: a living picture of the hospital day (the corridor photograph under a deep navy wash,
 * with a few calm "activity" cards drifting over it, all fictional). Right: the form on a clean card.
 * The form never animates, so staff and password managers can use it at once.
 * `hospital` set = a hospital's own sign-in page (/h/<slug>); unset = the shared platform sign-in.
 */
export function LoginScreen({ facility, address, blur, hospital, product }: { facility: string; address: string; blur?: string; hospital?: boolean; product: string }) {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-navy-950 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(480px,1fr)]">
      {/* ── Story side */}
      <section aria-label={`${facility} sign-in`} className="relative hidden overflow-hidden lg:block">
        <div className="absolute inset-0" style={blur ? { backgroundImage: `url(${blur})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
          <picture>
            <source type="image/avif" srcSet="/login/corridor-1000.avif 1000w, /login/corridor-1600.avif 1600w" sizes="58vw" />
            <source type="image/webp" srcSet="/login/corridor-1000.webp 1000w, /login/corridor-1600.webp 1600w" sizes="58vw" />
            <img src="/login/corridor-1000.jpg" alt="" fetchPriority="high" decoding="async" className="size-full object-cover object-[45%_50%]" />
          </picture>
        </div>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-navy-950/95 via-navy-950/75 to-navy-900/40" />
        <div aria-hidden className="animate-glow absolute -left-32 top-1/4 size-[520px] rounded-full bg-teal-500/25 blur-[110px]" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_left,black_20%,transparent_70%)]" />

        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <Link href="/" className="flex w-fit items-center gap-2.5 text-white"><Mark /><span className="text-[17px] font-bold tracking-tight">{product}</span></Link>

          <div className="max-w-xl">
            <p className="animate-rise inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[13px] font-semibold text-teal-100 ring-1 ring-white/15">
              <span className="animate-pulse-dot size-2 rounded-full bg-teal-500" aria-hidden />{hospital ? "Staff sign-in" : "One sign-in, every hospital"}
            </p>
            <h1 className="animate-rise mt-5 font-display text-[64px] leading-[0.95] text-white [animation-delay:80ms] xl:text-[80px]">{facility}</h1>
            <p className="animate-rise mt-4 max-w-md text-[17px] leading-relaxed text-white/70 [animation-delay:160ms]">
              {hospital ? (address || "Your hospital's workspace. Patients, wards, lab, pharmacy and billing in one place.") : "Sign in once. Your account opens your own hospital, and only the work your role needs."}
            </p>
          </div>

          {/* Fictional activity, purely decorative */}
          <div aria-hidden className="relative h-44">
            <Activity className="animate-float left-0 top-0" icon={<span className="token-face grid size-9 place-items-center rounded-lg bg-white text-[16px] font-bold text-navy-950">14</span>} title="Now calling · OPD 3" sub="Token 14, Dr. Iyer" />
            <Activity className="animate-float-slow left-64 top-16 [animation-delay:1.5s]" icon={<span className="grid size-9 place-items-center rounded-lg bg-teal-500/25 text-teal-100"><BedDouble className="size-5" /></span>} title="Bed GW-12 ready" sub="Cleaned 2 min ago" />
            <Activity className="animate-float left-10 top-28 [animation-delay:3s]" icon={<span className="grid size-9 place-items-center rounded-lg bg-[#3e5170]/60 text-[#d6deeb]"><FlaskConical className="size-5" /></span>} title="CBC verified" sub="Result sent to the chart" />
          </div>
        </div>
      </section>

      {/* ── Form side */}
      <section className="relative flex min-h-dvh flex-col bg-paper-100 px-5 py-6 sm:px-10 lg:rounded-l-[32px] lg:px-14 lg:py-8 lg:shadow-[-30px_0_80px_-30px_rgba(0,0,0,0.6)]">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-ink-900 lg:hidden"><Mark /><span className="font-bold">{product}</span></Link>
          <Link href="/" className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-ink-500 hover:bg-paper-200 hover:text-ink-900"><ArrowLeft className="size-4" aria-hidden />Back to site</Link>
        </div>

        {/* Phones: a compact version of the story */}
        <div className="relative mt-6 overflow-hidden rounded-2xl bg-navy-950 p-5 text-white lg:hidden">
          <div aria-hidden className="absolute -right-16 -top-16 size-56 rounded-full bg-teal-500/30 blur-3xl" />
          <p className="relative text-[13px] font-semibold text-teal-100">{hospital ? "Staff sign-in" : "One sign-in, every hospital"}</p>
          <p className="relative mt-1 font-display text-[34px] leading-none">{facility}</p>
        </div>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-8">
          <div className="rounded-3xl border border-line bg-paper-50 p-6 shadow-[0_30px_70px_-40px_rgba(8,18,33,0.55)] sm:p-8">
            <span className="grid size-11 place-items-center rounded-xl bg-navy-900 text-teal-100"><KeyRound className="size-5" aria-hidden /></span>
            <h2 className="mt-5 font-display text-[40px] leading-none text-ink-900">Welcome back</h2>
            <p className="mb-7 mt-2.5 text-[15px] leading-relaxed text-ink-500">{hospital ? `Sign in with your ${facility} staff account.` : "Use the work email your hospital gave you."}</p>
            <LoginForm />
          </div>
          <ul className="mt-6 grid grid-cols-3 gap-2 text-center text-[12px] font-medium text-ink-500">
            <li className="flex flex-col items-center gap-1.5 rounded-xl bg-paper-50/70 px-2 py-3 ring-1 ring-line"><Lock className="size-4 text-teal-700" aria-hidden />Encrypted</li>
            <li className="flex flex-col items-center gap-1.5 rounded-xl bg-paper-50/70 px-2 py-3 ring-1 ring-line"><ShieldCheck className="size-4 text-teal-700" aria-hidden />Hospital-only data</li>
            <li className="flex flex-col items-center gap-1.5 rounded-xl bg-paper-50/70 px-2 py-3 ring-1 ring-line"><ScrollText className="size-4 text-teal-700" aria-hidden />Every action logged</li>
          </ul>
        </div>
        <p className="mx-auto max-w-[420px] text-center text-[13px] text-ink-400">For authorised staff only. Sessions end after a period without use.</p>
      </section>
    </main>
  );
}

function Activity({ className, icon, title, sub }: { className: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div className={`absolute flex w-60 items-center gap-3 rounded-2xl bg-white/[0.08] p-3 text-white ring-1 ring-white/15 backdrop-blur-md ${className}`}>
      {icon}
      <div className="min-w-0"><p className="truncate text-[14px] font-semibold">{title}</p><p className="truncate text-[12px] text-white/60">{sub}</p></div>
    </div>
  );
}

export function Mark() {
  return (
    <span className="grid size-8 place-items-center rounded-lg bg-teal-500 text-navy-950 shadow-[inset_0_-2px_0_rgba(0,0,0,0.2)]" aria-hidden>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M4 7l4 10 4-8 4 8 4-10" /></svg>
    </span>
  );
}
