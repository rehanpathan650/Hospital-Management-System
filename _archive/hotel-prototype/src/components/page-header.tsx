import { cn } from "@/lib/utils";

export function PageHeader({ title, eyebrow, children, className }: { title: string; eyebrow?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("no-print flex flex-wrap items-end justify-between gap-3 border-b border-line bg-ivory-100 px-4 pb-3 pt-4 md:px-6", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-0.5 text-xs font-medium uppercase tracking-[0.08em] text-brass-700">{eyebrow}</div>}
        <h1 className="font-serif text-[26px] leading-tight text-ink-900">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function EmptyState({ title, children, icon }: { title: string; children?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong px-6 py-10 text-center">
      {icon && <div className="text-ink-400">{icon}</div>}
      <p className="font-serif text-lg text-ink-800">{title}</p>
      {children && <div className="max-w-sm text-sm text-ink-500">{children}</div>}
    </div>
  );
}

export function DeniedNotice({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div role="alert" className="mx-4 mt-3 rounded-md border border-cancelled/30 bg-cancelled-bg px-3 py-2 text-sm text-cancelled md:mx-6">
      That page isn&apos;t available for your role. You&apos;ve been brought to your home screen.
    </div>
  );
}
