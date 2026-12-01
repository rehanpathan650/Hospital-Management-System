"use client";

import * as React from "react";

/**
 * Unsaved-change guard shared by chart forms.
 * - Forms register what is unsaved ("vitals", "prescription"…).
 * - Leaving the page by an in-app link or closing/reloading the tab asks first.
 * - Switching sections of the same encounter is not "leaving": sections stay mounted and keep drafts.
 * Drafts live in component state only, so signing out or opening another patient discards them.
 */
const dirty = new Map<string, string>();
let installed = false;

function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("beforeunload", (e) => {
    if (dirty.size === 0) return;
    e.preventDefault();
    e.returnValue = "";
  });
  // Capture phase: runs before Next's <Link> handler, so cancelling here keeps the user on the page.
  document.addEventListener(
    "click",
    (e) => {
      if (dirty.size === 0 || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      const what = Array.from(new Set(dirty.values())).join(", ");
      if (window.confirm(`You have unsaved ${what} in this encounter. Leave without saving?`)) {
        dirty.clear();
      } else {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
}

export function useUnsavedChanges(label: string, isDirty: boolean) {
  const id = React.useId();
  React.useEffect(() => {
    install();
    if (isDirty) dirty.set(id, label);
    else dirty.delete(id);
    return () => { dirty.delete(id); };
  }, [id, label, isDirty]);
}

/** Small inline marker so staff can see which section holds unsent input. */
export function UnsavedHint({ show, children = "Not saved yet" }: { show: boolean; children?: React.ReactNode }) {
  if (!show) return null;
  return <span className="inline-flex items-center gap-1 text-xs font-medium text-warn"><span className="size-1.5 rounded-full bg-warn" aria-hidden />{children}</span>;
}
