import { NextResponse } from "next/server";
import { requireCap } from "@/lib/auth";
import { toActionError } from "@/lib/errors";
import { buildReport, REPORT_KINDS, toCSV, defaultRange, type ReportKind } from "@/lib/reports";
import { diffDays, isISODate } from "@/lib/dates";
import { today } from "@/lib/services";

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  try {
    await requireCap("reports.view");
    const { kind } = await params;
    if (!REPORT_KINDS.includes(kind as ReportKind)) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
    const url = new URL(req.url);
    const d = defaultRange(await today());
    const from = isISODate(url.searchParams.get("from")) ? url.searchParams.get("from")! : d.from;
    const to = isISODate(url.searchParams.get("to")) ? url.searchParams.get("to")! : d.to;
    if (to <= from || diffDays(from, to) > 400) return NextResponse.json({ error: "Choose a range of 1–400 days" }, { status: 400 });
    const report = await buildReport(kind as ReportKind, from, to);
    if (url.searchParams.get("format") === "json") return NextResponse.json(report);
    return new NextResponse(toCSV(report), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind}_${from}_to_${to}.csv"`, "Cache-Control": "no-store" },
    });
  } catch (e) {
    const r = toActionError(e);
    return NextResponse.json({ error: r.error }, { status: r.status ?? 500 });
  }
}
