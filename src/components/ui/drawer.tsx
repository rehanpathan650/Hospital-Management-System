"use client";

import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { useMotionPresets } from "@/components/motion";

/**
 * Detail drawer.
 * - Desktop (md+): right-side panel; the workspace stays visible and usable behind a light, non-blocking backdrop.
 * - Mobile: full-height detail view with its own back control (rendered by the caller's header).
 * Escape closes; focus returns to the element marked data-return-focus (the row that opened it).
 * Framer Motion is the only animation owner for the panel and backdrop.
 */
export function Drawer({ open, onClose, label, children, contentKey, returnFocusTo }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode; contentKey?: string; /** Fallback selector when the opener was re-rendered elsewhere (e.g. its row moved to another group). */ returnFocusTo?: string | null }) {
  const m = useMotionPresets();
  // Return focus to the triggering row as soon as the drawer closes — not after
  // the exit animation — so keyboard users never land on <body>.
  const wasOpen = React.useRef(open);
  React.useEffect(() => {
    if (wasOpen.current && !open) {
      const fallback = returnFocusTo;
      setTimeout(() => {
        const visible = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel)).find((n) => n.getClientRects().length > 0);
        const el = visible("[data-return-focus='true']") ?? (fallback ? visible(fallback) : undefined);
        el?.focus({ preventScroll: true });
        el?.scrollIntoView({ block: "nearest" });
      }, 0);
    }
    wasOpen.current = open;
  }, [open, returnFocusTo]);
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()} modal={false}>
      <AnimatePresence>
        {open && (
          <D.Portal forceMount>
            <motion.div
              key="backdrop"
              {...m.backdrop}
              aria-hidden
              onClick={onClose}
              className="fixed inset-0 z-40 bg-ink-900/40 md:pointer-events-none md:bg-ink-900/[0.06]"
            />
            <D.Content
              forceMount
              asChild
              aria-describedby={undefined}
              onInteractOutside={(e) => {
                // Keep the drawer open while staff keep working in the workspace behind it.
                const target = e.target as HTMLElement | null;
                if (target?.closest("[data-board-keep-open]")) e.preventDefault();
              }}
              // Focus return is handled on close (above); stop Radix moving focus to <body> on unmount.
              onCloseAutoFocus={(e) => e.preventDefault()}
            >
              <motion.div
                key="panel"
                {...m.drawer}
                className="fixed inset-0 z-50 flex flex-col bg-paper-50 shadow-[var(--shadow-panel)] focus:outline-none md:inset-y-0 md:left-auto md:right-0 md:w-[480px] md:border-l md:border-line"
              >
                <D.Title className="sr-only">{label}</D.Title>
                {/* Content swaps immediately; the new content fades in (no exit wait). */}
                <motion.div key={contentKey ?? "content"} initial={m.fade.initial} animate={m.fade.animate} transition={m.fade.transition} className="flex min-h-0 flex-1 flex-col">
                  {children}
                </motion.div>
              </motion.div>
            </D.Content>
          </D.Portal>
        )}
      </AnimatePresence>
    </D.Root>
  );
}
