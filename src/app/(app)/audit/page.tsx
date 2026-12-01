import Link from "next/link";
import { ChevronLeft, ChevronRight, ShieldAlert } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { isISODate } from "@/lib/dates";
import { ROLE_LABEL } from "@/lib/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Audit trail" };
export const dynamic = "force-dynamic";

/** Every audited action belongs to exactly one review category. Unknown actions still appear under "All". */
const GROUPS: Record<string, string[]> = {
  "Sign-in and security": ["LOGIN_SUCCEEDED", "LOGIN_FAILED", "LOGIN_THROTTLED", "LOGOUT", "ACCESS_DENIED"],
  "Record access": ["CHART_VIEWED", "RECORD_VIEWED", "NOTES_ACCESSED", "INVOICE_VIEWED", "INVOICE_PRINTED", "RECEIPT_PRINTED", "PATIENT_SEARCHED"],
  "Clinical": ["CONSULTATION_STARTED", "NOTE_SIGNED", "NOTE_AMENDED", "LAB_ORDERED", "RESULT_VERIFIED", "PRESCRIPTION_AUTHORIZED", "PRESCRIPTION_CANCELLED", "DISPENSED", "ENCOUNTER_COMPLETED"],
  "Inpatient": ["ADMITTED", "TRANSFERRED", "DISCHARGED", "BED_CLEANED", "BED_OUT_OF_SERVICE", "BED_RESERVED", "BED_AVAILABLE", "BED_CLEANING", "BED_OCCUPIED"],
  "Billing": ["PAYMENT_RECORDED", "REFUND", "DISCOUNT_APPLIED", "CHARGE_ADDED"],
  "Front desk": ["PATIENT_REGISTERED", "PATIENT_UPDATED", "APPOINTMENT_BOOKED", "WALK_IN_ADDED", "CHECKED_IN", "APPOINTMENT_RESCHEDULED", "APPOINTMENT_CANCELLED", "NO_SHOW"],
  "Administration": ["SETTINGS_UPDATED", "USER_CREATED", "USER_UPDATED", "STOCK_RECEIVED"],
};
const PAGE = 100;
const label = (a: string) => { const t = a.replaceAll("_", " ").toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
const OUTCOME: Record<string, string> = { success: "", denied: "bg-alert text-white", failed: "bg-warn-bg text-warn" };

/** Details are identifiers and small facts only; show them as readable pairs rather than JSON. */
function Details({ value }: { value: Prisma.JsonValue }) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value).filter(([, v]) => v !== null && v !== "" && typeof v !== "object");
  if (!entries.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {entries.slice(0, 6).map(([k, v]) => <span key={k} className="rounded bg-paper-200 px-1.5 text-xs text-ink-700"><span className="text-ink-500">{k}</span> {String(v)}</span>)}
    </span>
  );
}

function recordHref(type: string, id: string) {
  if (type === "Patient" && id !== "-") return `/patients/${id}`;
  if (type === "Invoice") return `/billing/${id}`;
  return null;
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ group?: string; user?: string; outcome?: string; day?: string; page?: string }> }) {
  await requirePage("audit.view");
  const sp = await searchParams;
  const s = await getSettings();
  const group = sp.group && (GROUPS[sp.group] || sp.group === "All") ? sp.group : "Sign-in and security";
  const outcome = ["success", "denied", "failed"].includes(sp.outcome ?? "") ? sp.outcome! : "";
  const day = sp.day && isISODate(sp.day) ? sp.day : "";
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  // Day boundaries in the facility's time zone (offset taken from that day).
  const dayRange = day ? (() => {
    const probe = new Date(`${day}T12:00:00Z`);
    const tzName = new Intl.DateTimeFormat("en-US", { timeZone: s.timezone, timeZoneName: "longOffset" }).formatToParts(probe).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
    const offset = tzName === "GMT" ? "+00:00" : tzName.replace("GMT", "");
    const start = new Date(`${day}T00:00:00${offset}`);
    return { gte: start, lt: new Date(start.getTime() + 86_400_000) };
  })() : undefined;
  const where: Prisma.AuditLogWhereInput = {
    ...(group !== "All" ? { action: { in: GROUPS[group] } } : {}),
    ...(sp.user ? { userId: sp.user } : {}),
    ...(outcome ? { outcome } : {}),
    ...(dayRange ? { createdAt: dayRange } : {}),
  };
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [logs, total, users, recent] = await Promise.all([
    prisma.auditLog.findMany({ where, include: { user: { select: { name: true, role: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    prisma.auditLog.count({ where }),
    prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.auditLog.groupBy({ by: ["action", "outcome"], where: { createdAt: { gte: weekAgo } }, _count: true }),
  ]);
  const groupCount = (g: string) => recent.filter((r) => g === "All" || GROUPS[g]?.includes(r.action)).reduce((t, r) => t + r._count, 0);
  const deniedWeek = recent.filter((r) => r.outcome === "denied" || r.action === "LOGIN_THROTTLED").reduce((t, r) => t + r._count, 0);
  const failedWeek = recent.filter((r) => r.action === "LOGIN_FAILED").reduce((t, r) => t + r._count, 0);

  const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: s.timezone, weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: s.timezone, hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const link = (over: Record<string, string>) => `/audit?${new URLSearchParams({ group, ...(sp.user ? { user: sp.user } : {}), ...(outcome ? { outcome } : {}), ...(day ? { day } : {}), ...over })}`;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  // Group rows under day headings.
  const byDay: { day: string; rows: typeof logs }[] = [];
  for (const l of logs) {
    const d = dayFmt.format(l.createdAt);
    if (byDay.at(-1)?.day !== d) byDay.push({ day: d, rows: [] });
    byDay.at(-1)!.rows.push(l);
  }

  return (
    <>
      <PageHeader eyebrow="Administration" title="Audit trail" />
      {(deniedWeek > 0 || failedWeek > 0) && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-navy-900 px-4 py-2.5 text-sm text-white md:px-8">
          <ShieldAlert className="size-4 text-teal-100" aria-hidden />
          <span>Last 7 days: <b className="token-face tnum">{failedWeek}</b> failed {failedWeek === 1 ? "sign-in" : "sign-ins"}, <b className="token-face tnum">{deniedWeek}</b> denied or locked {deniedWeek === 1 ? "attempt" : "attempts"}.</span>
          <Link className="font-semibold text-teal-100 underline-offset-4 hover:underline" href="/audit?group=Sign-in+and+security">Review</Link>
        </p>
      )}
      <nav aria-label="Audit categories" className="-mb-px flex gap-1 overflow-x-auto border-b border-line px-4 pt-3 scrollbar-thin md:px-8">
        {["Sign-in and security", "Record access", "Clinical", "Inpatient", "Billing", "Front desk", "Administration", "All"].map((g) => (
          <Link key={g} href={link({ group: g, page: "1" })} aria-current={g === group ? "page" : undefined} className={cn("flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-sm font-semibold", g === group ? "border-teal-600 text-ink-900" : "border-transparent text-ink-500 hover:text-ink-900")}>
            {g}<span className="tnum rounded bg-paper-200 px-1.5 text-xs text-ink-700" title="Entries in the last 7 days">{groupCount(g)}</span>
          </Link>
        ))}
      </nav>
      <form className="flex flex-wrap items-end gap-3 border-b border-line bg-paper-50 px-4 py-3 md:px-8">
        <input type="hidden" name="group" value={group} />
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink-700">Staff member
          <select name="user" defaultValue={sp.user ?? ""} className="h-10 min-w-48 rounded-md border border-line-strong bg-white px-2 font-normal"><option value="">Everyone</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink-700">Outcome
          <select name="outcome" defaultValue={outcome} className="h-10 rounded-md border border-line-strong bg-white px-2 font-normal"><option value="">Any</option><option value="success">Succeeded</option><option value="denied">Denied</option><option value="failed">Failed</option></select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink-700">Day
          <input type="date" name="day" defaultValue={day} className="h-10 rounded-md border border-line-strong bg-white px-2 font-normal" />
        </label>
        <Button type="submit" variant="primary">Apply filters</Button>
        {(sp.user || outcome || day) && <Button asChild variant="ghost"><Link href={`/audit?group=${encodeURIComponent(group)}`}>Clear</Link></Button>}
        <span className="tnum ml-auto text-sm text-ink-500">{total.toLocaleString("en-IN")} {total === 1 ? "entry" : "entries"}</span>
      </form>

      <div className="px-4 py-5 md:px-8">
        {logs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-6 py-12 text-center text-ink-500">No entries match these filters. Try another day or category.</p>
        ) : byDay.map(({ day: d, rows }) => (
          <section key={d} aria-label={d} className="mb-6">
            <h2 className="mb-2 text-[15px] font-bold">{d}</h2>
            <ol className="overflow-hidden rounded-xl border border-line bg-paper-50">
              {rows.map((l) => {
                const href = recordHref(l.entityType, l.entityId);
                return (
                  <li key={l.id} className={cn("grid grid-cols-[72px_minmax(0,1fr)] gap-x-4 gap-y-1 border-b border-line px-4 py-2.5 last:border-0 md:grid-cols-[80px_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.2fr)]", l.outcome === "denied" && "bg-alert-bg/50")}>
                    <span className="token-face tnum pt-0.5 text-sm text-ink-500">{timeFmt.format(l.createdAt)}</span>
                    <span className="min-w-0">
                      <span className="font-semibold">{label(l.action)}</span>
                      {l.outcome !== "success" && <span className={cn("ml-2 rounded px-1.5 text-xs font-bold", OUTCOME[l.outcome] ?? "bg-paper-200")}>{l.outcome}</span>}
                    </span>
                    <span className="col-start-2 min-w-0 text-sm md:col-start-auto">{l.user?.name ?? "System"}{l.user && <span className="text-ink-500">, {ROLE_LABEL[l.user.role].toLowerCase()}</span>}</span>
                    <span className="col-start-2 flex min-w-0 flex-col gap-1 text-sm md:col-start-auto">
                      <span className="text-ink-500">{l.entityType}{" "}{href ? <Link href={href} className="token-face text-teal-700 underline-offset-4 hover:underline">{l.entityId.slice(0, 10)}</Link> : l.entityId !== "-" ? <span className="token-face">{l.entityId.slice(0, 10)}</span> : null}</span>
                      {l.reason && <span className="text-ink-700">{l.reason}</span>}
                      <Details value={l.details} />
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
        {pages > 1 && (
          <nav aria-label="Pages" className="tnum flex items-center justify-end gap-2 text-sm">
            {page > 1 ? <Button size="sm" asChild><Link href={link({ page: String(page - 1) })}><ChevronLeft /> Newer</Link></Button> : <Button size="sm" disabled><ChevronLeft /> Newer</Button>}
            <span className="text-ink-500">Page {page} of {pages}</span>
            {page < pages ? <Button size="sm" asChild><Link href={link({ page: String(page + 1) })}>Older <ChevronRight /></Link></Button> : <Button size="sm" disabled>Older <ChevronRight /></Button>}
          </nav>
        )}
      </div>
    </>
  );
}
