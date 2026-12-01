"use client";

import * as React from "react";

/** On today's schedule, bring the current time row near the top of the grid once, on load. */
export function ScrollToNow() {
  React.useEffect(() => {
    const row = document.querySelector<HTMLElement>("[data-now]");
    const box = row?.closest<HTMLElement>("[data-schedule]");
    if (!row || !box) return;
    const header = box.querySelector("thead")?.getBoundingClientRect().height ?? 0;
    box.scrollTop = Math.max(0, row.offsetTop - header - 2 * row.offsetHeight);
  }, []);
  return null;
}
