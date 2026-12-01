"use client";

import * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ title, description, children, className, wide }: { title: string; description?: string; children: React.ReactNode; className?: string; wide?: boolean }) {
  return (
    <D.Portal>
      <D.Overlay className="animate-fade-in fixed inset-0 z-50 bg-ink-900/30" />
      <D.Content
        className={cn(
          "animate-fade-in fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-ivory-50 p-5 shadow-[var(--shadow-panel)]",
          wide ? "max-w-2xl" : "max-w-md",
          className,
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <D.Title className="font-serif text-xl text-ink-900">{title}</D.Title>
            {description ? <D.Description className="mt-1 text-sm text-ink-500">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          </div>
          <D.Close className="rounded p-1 text-ink-500 hover:bg-ivory-200 hover:text-ink-900" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}

/** Side panel that leaves the main workspace visible. */
export function SheetContent({ title, children, onClose, className, labelledBy }: { title: string; children: React.ReactNode; onClose?: () => void; className?: string; labelledBy?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-ink-900/10 lg:bg-transparent lg:pointer-events-none" />
      <D.Content
        aria-labelledby={labelledBy}
        onInteractOutside={(e) => {
          // On wide screens keep the board interactive behind the panel.
          const target = e.target as HTMLElement | null;
          if (target?.closest("[data-board-keep-open]")) e.preventDefault();
        }}
        onCloseAutoFocus={(e) => {
          // Return focus to the cell/booking that opened the panel if it still exists.
          const el = document.querySelector<HTMLElement>("[data-return-focus='true']");
          if (el) {
            e.preventDefault();
            el.focus({ preventScroll: true });
            el.removeAttribute("data-return-focus");
          }
        }}
        className={cn(
          "animate-panel-in fixed inset-y-0 right-0 z-50 flex w-full max-w-[460px] flex-col border-l border-line bg-ivory-50 shadow-[var(--shadow-panel)] focus:outline-none",
          className,
        )}
      >
        <D.Title className="sr-only">{title}</D.Title>
        <D.Description className="sr-only">Reservation details panel</D.Description>
        {children}
        {onClose ? null : null}
      </D.Content>
    </D.Portal>
  );
}
