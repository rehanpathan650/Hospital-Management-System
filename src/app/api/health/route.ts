import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/health — liveness + readiness for load balancers and monitors.
 * Public, no patient data. 200 when the database answers, 503 otherwise.
 */
export async function GET() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const [conn] = await prisma.$queryRaw<{ active: bigint; max: number }[]>`
      SELECT count(*) FILTER (WHERE state = 'active') AS active, current_setting('max_connections')::int AS max FROM pg_stat_activity`;
    return NextResponse.json(
      { status: "ok", db: { latencyMs: Date.now() - started, activeConnections: Number(conn?.active ?? 0), maxConnections: conn?.max }, uptimeS: Math.round(process.uptime()), version: process.env.APP_VERSION ?? "dev" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ status: "degraded", db: "unreachable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
