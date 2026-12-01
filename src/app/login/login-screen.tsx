"use client";

import * as React from "react";
import { gsap } from "gsap";
import { Cross, ShieldCheck } from "lucide-react";
import { usePrefersReducedMotion } from "@/components/motion";
import { LoginForm } from "./login-form";

/**
 * Asymmetric sign-in. The left side is an original photograph of a sunlit hospital corridor.
 * GSAP owns one short moment: a slow push-in on the photo while the hospital name rises.
 * The form never animates, so staff (and password managers) can use it immediately.
 */
export function LoginScreen({ facility, address, blur }: { facility: string; address: string; blur?: string }) {
  const reduce = usePrefersReducedMotion();
  const imgRef = React.useRef<HTMLDivElement>(null);
  const titleRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    if (reduce || !imgRef.current || !titleRef.current) return;
    let tl: gsap.core.Timeline | undefined;
    const ctx = gsap.context(() => {
      tl = gsap.timeline({ defaults: { ease: "power2.out" } });
      tl.fromTo(imgRef.current, { scale: 1.08 }, { scale: 1, duration: 1.6 }, 0);
      tl.fromTo(titleRef.current, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.8 }, 0.3);
    });
    // Background tabs throttle frames: never leave the name hidden.
    const done = window.setTimeout(() => tl?.progress(1), 2000);
    return () => { window.clearTimeout(done); ctx.revert(); };
  }, [reduce]);

  return (
    <main className="min-h-dvh bg-paper-100 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(460px,1fr)]">
      {/* Photograph */}
      <section aria-label={`${facility} sign-in`} className="relative h-60 overflow-hidden bg-navy-900 sm:h-80 lg:sticky lg:top-0 lg:h-dvh">
        <div ref={imgRef} className="absolute inset-0 will-change-transform" style={blur ? { backgroundImage: `url(${blur})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
          <picture>
            <source type="image/avif" srcSet="/login/corridor-640.avif 640w, /login/corridor-1000.avif 1000w, /login/corridor-1600.avif 1600w" sizes="(min-width: 1024px) 58vw, 100vw" />
            <source type="image/webp" srcSet="/login/corridor-640.webp 640w, /login/corridor-1000.webp 1000w, /login/corridor-1600.webp 1600w" sizes="(min-width: 1024px) 58vw, 100vw" />
            <img src="/login/corridor-1000.jpg" alt="" fetchPriority="high" decoding="async" className="size-full object-cover object-[50%_55%] lg:object-[45%_50%]" />
          </picture>
        </div>
        {/* Shade only where the name sits, so the light in the photo stays bright. */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-navy-950/90 via-navy-950/40 to-transparent" />
        <div ref={titleRef} className="absolute inset-x-0 bottom-0 px-6 pb-6 sm:px-10 sm:pb-9 lg:px-14 lg:pb-14">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur-sm">
            <Cross className="size-4 text-teal-100" aria-hidden />Staff sign-in
          </p>
          <h1 className="max-w-2xl font-display text-[38px] leading-[0.98] text-white [text-shadow:0_2px_24px_rgba(8,18,33,0.45)] sm:text-[52px] lg:text-[76px]">{facility}</h1>
          {address && <p className="mt-3 hidden max-w-lg text-[15px] text-white/75 lg:block">{address}</p>}
        </div>
      </section>

      {/* Form: rendered immediately, never animated */}
      <section className="flex flex-col px-6 pb-8 pt-8 sm:px-10 lg:min-h-dvh lg:px-14 lg:py-10">
        <div className="hidden items-center gap-2.5 lg:flex">
          <span className="grid size-9 place-items-center rounded-lg bg-navy-900 text-white"><Cross className="size-5" aria-hidden /></span>
          <span className="text-sm font-semibold text-ink-700">{facility}</span>
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center lg:py-10">
          <h2 className="font-display text-[44px] leading-none text-ink-900 lg:text-[56px]">Welcome back</h2>
          <p className="mb-8 mt-3 text-[15px] leading-relaxed text-ink-500">Sign in with your hospital staff account. You&apos;ll see the work for your role.</p>
          <LoginForm />
        </div>
        <footer className="mx-auto mt-8 w-full max-w-[400px] border-t border-line pt-4 text-sm text-ink-500 lg:mt-0">
          <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden />For staff only. Activity is recorded. Sessions end after a period without use, and on shared computers when you sign out.</p>
        </footer>
      </section>
    </main>
  );
}
