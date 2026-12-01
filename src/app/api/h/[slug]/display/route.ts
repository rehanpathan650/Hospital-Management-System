import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { tenant } from "@/lib/tenant";
import { getSettings } from "@/lib/hms";
import { hospitalBySlug } from "@/lib/hospitals";
import { fromISO, hotelToday } from "@/lib/dates";

/** Public waiting-room feed for one hospital: tokens, doctors and rooms only, never patient data. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const hospital = await hospitalBySlug((await params).slug);
  if (!hospital) return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return tenant.run(hospital.id, async () => {
    const s = await getSettings();
    const t = fromISO(hotelToday(s.timezone));
    const [doctors, appts] = await Promise.all([
      prisma.doctor.findMany({ include: { user: { select: { name: true } }, department: { select: { name: true } } }, orderBy: { room: "asc" } }),
      prisma.appointment.findMany({ where: { date: t, status: { in: ["CHECKED_IN", "IN_CONSULTATION"] } }, select: { doctorId: true, token: true, status: true, checkedInAt: true }, orderBy: { token: "asc" } }),
    ]);
    const rows = doctors
      .map((d) => {
        const mine = appts.filter((a) => a.doctorId === d.id);
        return {
          doctor: d.user.name,
          department: d.department.name,
          room: d.room,
          serving: mine.find((a) => a.status === "IN_CONSULTATION")?.token ?? null,
          next: mine.filter((a) => a.status === "CHECKED_IN").sort((a, b) => (a.checkedInAt?.getTime() ?? 0) - (b.checkedInAt?.getTime() ?? 0)).map((a) => a.token).slice(0, 5),
        };
      })
      .filter((r) => r.serving !== null || r.next.length);
    return NextResponse.json({ facility: s.name, timezone: s.timezone, rows, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  });
}
