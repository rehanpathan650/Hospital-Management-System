"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPage } from "@/components/status-page";

/** Failures on pages outside the staff shell: sign-in, waiting-room display, print views. */
export default function PublicError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  const router = useRouter();
  const [retrying, startRetry] = React.useTransition();
  // Server-side failures need fresh data, not just a client re-render.
  const retry = () => startRetry(() => { router.refresh(); reset(); });
  React.useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div role="alert">
      <StatusPage
        fullScreen
        headingRef={ref}
        tone="alert"
        sign="500"
        signNote={error.digest ? `ref ${error.digest.slice(0, 10)}` : "Page error"}
        title="This page couldn't load"
        actions={<>
          <Button asChild variant="secondary"><Link href="/login">Go to sign-in</Link></Button>
          <Button variant="primary" loading={retrying} onClick={retry}><RotateCcw /> Try again</Button>
        </>}
      >
        Check the network connection and try again. If the problem continues, tell IT the reference on the sign.
      </StatusPage>
    </div>
  );
}
