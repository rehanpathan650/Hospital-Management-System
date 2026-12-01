"use client";

import * as React from "react";
import { Check, Eye, EyeOff, Loader2, LogOut } from "lucide-react";
import { changePasswordAction, logoutAction, type ChangePasswordState } from "@/app/actions";
import { cn } from "@/lib/utils";

const field = "h-12 w-full rounded-lg border bg-white px-3.5 pr-11 text-base text-ink-900 focus-visible:border-teal-500 focus-visible:outline-2 focus-visible:outline-teal-500";

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, action, pending] = React.useActionState<ChangePasswordState, FormData>(changePasswordAction, null);
  const [next, setNext] = React.useState("");
  const [show, setShow] = React.useState(false);
  const checks = [
    { ok: next.length >= 12, text: "At least 12 characters" },
    { ok: next.length > 0 && !next.toLowerCase().includes(email.split("@")[0].toLowerCase()), text: "Doesn't include your email name" },
  ];
  const errRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => { if (state?.error) errRef.current?.focus(); }, [state]);
  return (
    <>
      <form action={action} className="mt-6 flex flex-col gap-4">
        {/* Lets password managers save the new password against the right account. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        {state?.error && <p ref={errRef} tabIndex={-1} role="alert" className="rounded-lg border border-alert/30 bg-alert-bg px-3 py-2.5 text-sm font-medium text-alert outline-none">{state.error}</p>}
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink-700">Current or temporary password
          <input name="current" type="password" autoComplete="current-password" required autoFocus className={cn(field, state?.field === "current" ? "border-alert" : "border-line-strong")} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink-700">New password
          <span className="relative">
            <input name="next" type={show ? "text" : "password"} autoComplete="new-password" required minLength={12} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} aria-describedby="pw-rules" className={cn(field, state?.field === "next" ? "border-alert" : "border-line-strong")} />
            <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-md text-ink-500 hover:bg-paper-200">{show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}</button>
          </span>
        </label>
        <ul id="pw-rules" className="-mt-1 space-y-1 text-sm">
          {checks.map((c) => <li key={c.text} className={cn("flex items-center gap-2", c.ok ? "text-ok" : "text-ink-500")}><Check className={cn("size-4", !c.ok && "opacity-30")} aria-hidden />{c.text}<span className="sr-only">{c.ok ? " (met)" : " (not met yet)"}</span></li>)}
          <li className="text-ink-500">A few unrelated words make a strong, memorable password.</li>
        </ul>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink-700">Type the new password again
          <input name="confirm" type={show ? "text" : "password"} autoComplete="new-password" required className={cn(field, state?.field === "confirm" ? "border-alert" : "border-line-strong")} />
        </label>
        <button type="submit" disabled={pending} className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 text-base font-bold text-white hover:bg-teal-700 disabled:opacity-70">
          {pending ? <><Loader2 className="size-4 animate-spin" aria-hidden />Saving…</> : "Save and continue"}
        </button>
      </form>
      <form action={logoutAction} className="mt-4 text-center">
        <button type="submit" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-500 hover:text-ink-900"><LogOut className="size-4" aria-hidden />Sign out instead</button>
      </form>
    </>
  );
}
