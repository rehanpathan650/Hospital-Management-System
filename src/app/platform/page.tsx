import { requirePlatform } from "@/lib/auth";
import { hospitalOverview } from "@/lib/platform";
import { PRODUCT } from "@/lib/hospitals";
import { logoutAction } from "@/app/actions";
import { LogOut } from "lucide-react";
import { PlatformConsole } from "./console";

export const metadata = { title: "Platform console" };
export const dynamic = "force-dynamic";

/** The platform owner's console: every customer hospital, its status and its administrators. No patient records. */
export default async function PlatformPage() {
  const user = await requirePlatform();
  const hospitals = await hospitalOverview();
  return (
    <div className="min-h-dvh bg-paper-100">
      <header className="relative overflow-hidden bg-navy-950 text-white">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-40 size-[520px] rounded-full bg-teal-500/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <Mark />
            <span className="text-[17px] font-bold tracking-tight">{PRODUCT}</span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[12px] font-semibold text-teal-100 ring-1 ring-white/15">Platform</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-white/70 sm:inline">{user.email}</span>
            <form action={logoutAction}>
              <button type="submit" className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 font-semibold text-white/85 ring-1 ring-white/20 hover:bg-white/10 hover:text-white">
                <LogOut className="size-4" aria-hidden />Sign out
              </button>
            </form>
          </div>
        </div>
        <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-8 sm:pt-12">
          <p className="text-sm font-semibold text-teal-100">Platform console</p>
          <h1 className="mt-2 max-w-2xl font-display text-[40px] leading-[1.02] sm:text-[56px]">Every hospital, one place.</h1>
          <p className="mt-3 max-w-xl text-[15px] text-white/70">Open hospitals, hand their first administrator a sign-in, and suspend access when needed. Patient records stay inside each hospital. This console never shows them.</p>
        </div>
      </header>
      <main className="relative mx-auto -mt-16 max-w-6xl px-4 pb-16 sm:px-8">
        <PlatformConsole hospitals={hospitals.map((h) => ({ ...h, createdAt: h.createdAt.toISOString() }))} />
      </main>
    </div>
  );
}

function Mark() {
  return (
    <span className="grid size-8 place-items-center rounded-lg bg-teal-500 text-navy-950 shadow-[inset_0_-2px_0_rgba(0,0,0,0.2)]" aria-hidden>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M4 7l4 10 4-8 4 8 4-10" /></svg>
    </span>
  );
}
