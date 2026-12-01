import * as React from "react";

/**
 * Shared layout for not-found, error and offline states, styled as the hospital's hanging wayfinding signs.
 * The sign carries a short code staff can quote to IT; the copy says what happened and what to do next.
 */
export function StatusPage({ sign, signNote, title, children, actions, tone = "navy", fullScreen = false, headingRef }: {
  sign: string;
  signNote: string;
  title: string;
  children: React.ReactNode;
  actions: React.ReactNode;
  tone?: "navy" | "alert";
  fullScreen?: boolean;
  headingRef?: React.Ref<HTMLHeadingElement>;
}) {
  return (
    <div className={fullScreen ? "grid min-h-dvh place-items-center bg-paper-100 px-4 py-12" : "grid flex-1 place-items-center px-4 py-16"}>
      <div className="w-full max-w-lg">
        {/* Hanging sign */}
        <div aria-hidden className="mx-auto mb-8 w-fit">
          <div className="flex justify-between px-10"><span className="h-6 w-0.5 bg-ink-400" /><span className="h-6 w-0.5 bg-ink-400" /></div>
          <div className={`flex items-center gap-6 rounded-lg px-6 py-3 text-white shadow-[0_10px_30px_-12px_rgba(13,26,46,0.6)] ${tone === "alert" ? "bg-alert" : "bg-navy-900"}`}>
            <span className="token-face text-3xl leading-none">{sign}</span>
            <span className="token-face text-sm text-teal-100">{signNote}</span>
          </div>
        </div>
        <h1 ref={headingRef} tabIndex={-1} className="text-center text-[28px] font-bold leading-tight tracking-[-0.015em] text-ink-900 outline-none">{title}</h1>
        <div className="mx-auto mt-3 max-w-md text-center text-[15px] text-ink-500">{children}</div>
        <div className="mt-7 flex flex-wrap justify-center gap-2">{actions}</div>
      </div>
    </div>
  );
}
