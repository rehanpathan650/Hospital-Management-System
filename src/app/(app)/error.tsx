"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/back-button";
import { StatusPage } from "@/components/status-page";

/**
 * Screen-level failure inside the staff app. Never shows the error message (it may contain data);
 * the digest lets IT find the matching server log line. Offline gets its own wording.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const [retrying, startRetry] = React.useTransition();
  // Server-side failures need fresh data, not just a client re-render.
  const retry = () => startRetry(() => { router.refresh(); reset(); });
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    ref.current?.focus();
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  return (
    <div role="alert" className="flex flex-1">
      <StatusPage
        headingRef={ref}
        tone="alert"
        sign={online ? "500" : "OFF"}
        signNote={online ? (error.digest ? `ref ${error.digest.slice(0, 10)}` : "Screen error") : "No connection"}
        title={online ? "This screen couldn't load" : "You're offline"}
        actions={<>
          <BackButton />
          <Button asChild variant="secondary"><Link href="/">Go to home</Link></Button>
          <Button variant="primary" loading={retrying} onClick={retry}><RotateCcw /> Try again</Button>
        </>}
      >
        {online
          ? <>Nothing you saved earlier was lost. Try again in a moment. If it keeps happening, tell IT the reference on the sign{error.digest ? <> (<span className="token-face text-ink-700">{error.digest}</span>)</> : null}.</>
          : <>This computer has lost its network connection. Reconnect, then choose Try again. Anything you already saved is safe.</>}
      </StatusPage>
    </div>
  );
}
