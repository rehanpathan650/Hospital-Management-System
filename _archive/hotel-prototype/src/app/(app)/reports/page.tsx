import Link from "next/link";
import { Download } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { buildReport, defaultRange, REPORT_KINDS, type ReportKind } from "@/lib/reports";
import { today } from "@/lib/services";
import { diffDays, fmtDate, isISODate, addDays } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export const metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

const LABEL: Record<ReportKind, string> = { occupancy: "Occupancy", revenue: "Room revenue", payments: "Payments collected", outstanding: "Outstanding balances" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePage("reports.view");
  const sp = await searchParams;
  const t = await today();
  const d = defaultRange(t);
  const tab = REPORT_KINDS.includes(sp.tab as ReportKind) ? (sp.tab as ReportKind) : "occupancy";
  let from = sp.from && isISODate(sp.from) ? sp.from : d.from;
  let to = sp.to && isISODate(sp.to) ? addDays(sp.to, 1) : d.to; // UI "to" is inclusive
  let rangeError: string | null = null;
  if (to <= from || diffDays(from, to) > 400) {
    rangeError = "Choose an end date on or after the start date (max 400 days). Showing the last 14 days.";
    from = d.from;
    to = d.to;
  }
  const report = await buildReport(tab, from, to);
  const qs = (k: ReportKind) => `?tab=${k}&from=${from}&to=${addDays(to, -1)}`;
  const presets = [
    { label: "Last 7 days", from: addDays(t, -6), to: t },
    { label: "Last 30 days", from: addDays(t, -29), to: t },
    { label: "Next 14 days", from: t, to: addDays(t, 13) },
    { label: "This month", from: t.slice(0, 8) + "01", to: addDays(addDays(t.slice(0, 8) + "01", 32).slice(0, 8) + "01", -1) },
  ];

  return (
    <>
      <PageHeader eyebrow="Reports" title={LABEL[tab]}>
        <Button asChild variant="primary"><a href={`/api/reports/${tab}?from=${from}&to=${to}`} download><Download /> Export CSV</a></Button>
      </PageHeader>
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3 md:px-6">
        <nav className="flex flex-wrap gap-1" aria-label="Report">
          {REPORT_KINDS.map((k) => (
            <Link key={k} href={qs(k)} aria-current={tab === k ? "page" : undefined} className={cn("rounded-md px-3 py-1.5 text-sm font-medium", tab === k ? "bg-ink-900 text-ivory-50" : "text-ink-700 hover:bg-ivory-200")}>{LABEL[k]}</Link>
          ))}
        </nav>
        <form className="ml-auto flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value={tab} />
          <label className="flex flex-col gap-1 text-[11px] font-medium uppercase tracking-wide text-ink-500">From<Input type="date" name="from" defaultValue={from} className="w-38" /></label>
          <label className="flex flex-col gap-1 text-[11px] font-medium uppercase tracking-wide text-ink-500">To<Input type="date" name="to" defaultValue={addDays(to, -1)} className="w-38" /></label>
          <Button type="submit">Apply</Button>
        </form>
      </div>
      <div className="flex flex-wrap gap-1.5 px-4 pt-3 md:px-6">
        {presets.map((p) => <Link key={p.label} href={`?tab=${tab}&from=${p.from}&to=${p.to}`} className="rounded-full border border-line-strong px-2.5 py-0.5 text-xs hover:bg-ivory-200">{p.label}</Link>)}
      </div>
      {rangeError && <p role="alert" className="mx-4 mt-3 rounded-md bg-cancelled-bg px-3 py-2 text-sm text-cancelled md:mx-6">{rangeError}</p>}
      <div className="px-4 py-4 md:px-6">
        <p className="mb-2 text-sm text-ink-500">{fmtDate(from, "long")} – {fmtDate(addDays(to, -1), "long")}{tab === "outstanding" ? " · stays overlapping this range with a non-zero balance" : ""}</p>
        {report.rows.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong px-6 py-10 text-center text-ink-500">No data for this range.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line bg-ivory-50">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] uppercase tracking-[0.06em] text-ink-500">
                  {report.columns.map((c, i) => <th key={c} className={cn("px-4 py-2 font-medium", i === 0 || typeof report.rows[0]?.[i] === "string" ? "text-left" : "text-right")}>{c}</th>)}
                </tr>
              </thead>
              <tbody className="tnum">
                {report.rows.map((r, ri) => (
                  <tr key={ri} className="border-b border-line last:border-0">
                    {r.map((v, i) => (
                      <td key={i} className={cn("px-4 py-1.5", typeof v === "number" ? "text-right" : "", i === 0 && "whitespace-nowrap")}>
                        {report.money.includes(i) && typeof v === "number" ? formatMoney(v) : i === 0 && isISODate(v) ? fmtDate(String(v), "long") : v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {report.totals && (
                <tfoot className="tnum">
                  <tr className="border-t-2 border-ink-900 font-semibold">
                    {report.totals.map((v, i) => <td key={i} className={cn("px-4 py-2", typeof v === "number" ? "text-right" : "")}>{report.money.includes(i) && typeof v === "number" ? formatMoney(v) : v}</td>)}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </>
  );
}
