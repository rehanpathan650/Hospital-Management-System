"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/errors";
import { useToast } from "./ui/toast";

/**
 * Runs a server action with pending state, error capture, success toast and
 * a soft refresh (keeps client state and scroll position).
 */
export function useAction() {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  const exec = React.useCallback(
    <T,>(fn: () => Promise<ActionResult<T>>, opts: { onSuccess?: (data: T) => void; successMessage?: string; refresh?: boolean } = {}) =>
      new Promise<ActionResult<T>>((resolve) => {
        setError(null);
        startTransition(async () => {
          let res: ActionResult<T>;
          try {
            res = await fn();
          } catch {
            res = { ok: false, error: "Couldn't reach the server. Check the connection and try again." };
          }
          if (res.ok) {
            const msg = opts.successMessage ?? res.message;
            if (msg) toast("success", msg);
            opts.onSuccess?.(res.data);
            if (opts.refresh !== false) router.refresh();
          } else {
            setError(res.error);
            if (res.status === 401) router.push("/login");
          }
          resolve(res);
        });
      }),
    [router, toast],
  );

  return { exec, pending, error, setError };
}
