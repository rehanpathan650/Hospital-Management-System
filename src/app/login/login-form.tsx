"use client";

import * as React from "react";
import { useActionState } from "react";
import { AlertTriangle, Eye, EyeOff, Loader2, WifiOff, ArrowRight } from "lucide-react";
import { loginAction, type LoginState } from "@/app/actions";
import { cn } from "@/lib/utils";

const field =
  "h-12 w-full rounded-lg border bg-white px-3.5 text-base text-ink-900 placeholder:text-ink-400 transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-teal-500 focus-visible:border-teal-500";

/** Wraps the server action so a dropped connection becomes a designed state, not a crash. */
async function submit(prev: LoginState, fd: FormData): Promise<LoginState> {
  try {
    return await loginAction(prev, fd);
  } catch (e) {
    const digest = (e as { digest?: string } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) throw e; // successful sign-in
    return { error: "We couldn't reach the server. Check the connection and try again.", code: "NETWORK", email: String(fd.get("email") ?? "") };
  }
}

export function LoginForm() {
  const [state, action, pending] = useActionState(submit, undefined);
  const [show, setShow] = React.useState(false);
  const [password, setPassword] = React.useState(""); // controlled: survives a failed network attempt
  const [caps, setCaps] = React.useState(false);
  const [forgot, setForgot] = React.useState(false);
  const pwRef = React.useRef<HTMLInputElement>(null);
  const emailRef = React.useRef<HTMLInputElement>(null);

  // Desktop: start in the email field. Touch devices: don't pop the keyboard over the layout.
  React.useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches && document.activeElement === document.body) emailRef.current?.focus();
  }, []);

  // After a failed attempt, put the cursor where the fix happens.
  React.useEffect(() => {
    if (state?.code === "INVALID") { pwRef.current?.focus(); pwRef.current?.select(); }
    if (state?.code === "MISSING") (emailRef.current?.value ? pwRef : emailRef).current?.focus();
  }, [state]);

  const invalid = state?.code === "INVALID" || state?.code === "MISSING";
  return (
    <form action={action} className="flex flex-col gap-4" noValidate aria-describedby={state?.error ? "login-error" : undefined}>
      {state?.error && (
        <div id="login-error" role="alert" aria-live="assertive" className={cn("flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm", state.code === "NETWORK" ? "border-warn/40 bg-warn-bg text-warn" : "border-alert/30 bg-alert-bg text-alert")}>
          {state.code === "NETWORK" ? <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>{state.error}</span>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm font-semibold text-ink-700">Work email</label>
        <input
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={state?.email ?? ""}
          aria-invalid={invalid || undefined}
          className={cn(field, invalid ? "border-alert" : "border-line-strong")}
          placeholder="name@hospital.org"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-sm font-semibold text-ink-700">Password</label>
        <div className="relative">
          <input
            ref={pwRef}
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby="caps-warning"
            onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
            className={cn(field, "pr-11", invalid ? "border-alert" : "border-line-strong")}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-pressed={show}
            aria-controls="password"
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-ink-500 hover:bg-paper-200 hover:text-ink-900"
          >
            {show ? <EyeOff className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-warn" id="caps-warning" aria-live="polite">{caps ? "Caps Lock is on." : ""}</span>
          <button type="button" onClick={() => setForgot((v) => !v)} aria-expanded={forgot} aria-controls="forgot-help" className="rounded text-[13px] font-medium text-teal-700 hover:underline">
            Forgot password?
          </button>
        </div>
        {forgot && (
          <p id="forgot-help" className="rounded-md bg-paper-200 px-3 py-2 text-xs text-ink-700">
            Ask your hospital administrator to issue a temporary password. You will choose your own when you next sign in.
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="mt-2 inline-flex h-13 items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 text-base font-bold text-white shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)] transition-colors hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 disabled:cursor-progress disabled:opacity-80"
      >
        {pending ? (<><Loader2 className="size-4 animate-spin" aria-hidden /> Signing in…</>) : (<>Sign in <ArrowRight className="size-4" aria-hidden /></>)}
      </button>
      <p className="text-center text-xs text-ink-400" aria-live="polite">{pending ? "Checking your account…" : "Shared workstation? Sign out when you leave."}</p>
    </form>
  );
}
