"use client";

import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { useMotionPresets } from "@/components/motion";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

/**
 * Modal dialog for short, focused tasks (payments, refunds, staff accounts).
 * Phones: a bottom sheet that stays above the keyboard. Larger screens: a centred card.
 * Framer Motion owns the entrance; reduced motion makes it instant.
 */
export function DialogContent({ title, description, children, className, wide }: { title: string; description?: string; children: React.ReactNode; className?: string; wide?: boolean }) {
  const m = useMotionPresets();
  // Dialogs here mount already open and unmount on close, which skips Radix's own focus return.
  // Remember what had focus (usually the button that opened it) and put focus back when it closes.
  const [opener] = React.useState(() => (typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null));
  React.useEffect(() => () => {
    window.setTimeout(() => { if (opener?.isConnected && (document.activeElement === document.body || !document.activeElement)) opener.focus(); }, 0);
  }, [opener]);
  return (
    <D.Portal>
      <D.Overlay asChild>
        <motion.div {...m.backdrop} className="fixed inset-0 z-50 bg-navy-950/45 backdrop-blur-[2px]" />
      </D.Overlay>
      <D.Content asChild>
        <motion.div
          {...m.dialog}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-2xl bg-paper-50 shadow-[0_-12px_40px_-12px_rgba(8,18,33,0.45)] focus:outline-none",
            "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100vw-48px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:shadow-[0_24px_64px_-20px_rgba(8,18,33,0.55)]",
            wide ? "sm:max-w-2xl" : "sm:max-w-[480px]",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 pb-3.5 pt-4">
            {/* Grab handle on phones signals a sheet */}
            <span aria-hidden className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-line-strong sm:hidden" />
            <div className="min-w-0">
              <D.Title className="text-xl font-bold leading-tight text-ink-900">{title}</D.Title>
              {description ? <D.Description className="mt-1 text-sm text-ink-500">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className="-mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-ink-500 hover:bg-paper-200 hover:text-ink-900" aria-label="Close">
              <X className="size-5" />
            </D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-4 scrollbar-thin">{children}</div>
        </motion.div>
      </D.Content>
    </D.Portal>
  );
}

/** Action row that stays visible at the bottom of a long dialog. Put it last inside the dialog's form. */
export function DialogFooter({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="sticky -bottom-4 -mx-5 -mb-4 mt-2 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-paper-50 px-5 py-3">
      {note && <span className="mr-auto text-sm text-ink-500">{note}</span>}
      {children}
    </div>
  );
}
