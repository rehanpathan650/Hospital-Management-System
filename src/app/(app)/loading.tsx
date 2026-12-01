/** Route-change placeholder: keeps the shell steady and shows where content will appear. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite" className="flex flex-1 flex-col">
      <span className="sr-only">Loading…</span>
      <div className="border-b border-line bg-paper-100 px-4 py-4 md:px-6">
        <div className="h-3 w-24 animate-pulse rounded bg-paper-300" />
        <div className="mt-2 h-6 w-56 animate-pulse rounded bg-paper-300" />
      </div>
      <div className="flex flex-col gap-2 px-4 py-4 md:px-6">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-12 animate-pulse rounded-md bg-paper-200" style={{ animationDelay: `${i * 60}ms` }} />)}
      </div>
    </div>
  );
}
