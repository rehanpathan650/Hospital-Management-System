"use client";

import "./globals.css";

/**
 * Last resort when the root layout itself fails. Renders its own <html> and avoids app components
 * (they may be what failed), so it uses only plain markup and the shared stylesheet.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body className="grid min-h-dvh place-items-center bg-paper-100 px-4 font-sans text-ink-900">
        <main role="alert" className="max-w-md text-center">
          <p className="mx-auto mb-6 w-fit rounded-lg bg-alert px-6 py-3 font-mono text-3xl font-bold text-white">500</p>
          <h1 className="text-[26px] font-bold">The system couldn&apos;t start this page</h1>
          <p className="mt-2 text-ink-500">Nothing you saved was lost. Reload the page. If it keeps happening, tell IT{error.digest ? <> the reference <span className="font-mono text-ink-700">{error.digest}</span></> : null}.</p>
          <div className="mt-6 flex justify-center gap-2">
            <button onClick={() => reset()} className="h-10 rounded-md bg-teal-600 px-4 font-semibold text-white hover:bg-teal-700">Try again</button>
            {/* A full page load on purpose: client navigation may be what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="grid h-10 place-items-center rounded-md border border-line-strong bg-white px-4 font-semibold">Go to home</a>
          </div>
        </main>
      </body>
    </html>
  );
}
