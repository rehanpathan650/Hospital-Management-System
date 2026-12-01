import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/services";
import { addDays, fromISO, hotelToday, toISO } from "@/lib/dates";
import { DeniedNotice } from "@/components/page-header";
import { HousekeepingQueue, type HkTask } from "@/components/housekeeping/queue";

export const metadata = { title: "Housekeeping" };
export const dynamic = "force-dynamic";

/**
 * Housekeeping sees rooms and tasks only. No guest contact details or
 * billing are selected here, so they never reach the browser.
 */
export default async function HousekeepingPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requirePage("housekeeping.view");
  const sp = await searchParams;
  const settings = await getSettings();
  const today = hotelToday(settings.timezone);
  const t = fromISO(today);
  const [tasks, arrivals, inHouse, blocks, done] = await Promise.all([
    prisma.housekeepingTask.findMany({ where: { status: { not: "DONE" } }, include: { room: { include: { roomType: { select: { name: true, code: true } } } } } }),
    prisma.reservation.findMany({
      where: { status: { in: ["CONFIRMED", "TENTATIVE"] }, roomId: { not: null }, checkIn: { gte: t, lte: fromISO(addDays(today, 1)) } },
      select: { roomId: true, checkIn: true, arrivalTime: true },
    }),
    prisma.reservation.findMany({ where: { status: "CHECKED_IN" }, select: { roomId: true, checkOut: true } }),
    prisma.maintenanceBlock.findMany({ where: { active: true, startDate: { lte: t }, endDate: { gt: t } }, select: { roomId: true, reason: true } }),
    prisma.housekeepingTask.count({ where: { status: "DONE", completedAt: { gte: new Date(Date.now() - 18 * 3600_000) } } }),
  ]);
  const prioRank = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 } as const;
  const items: HkTask[] = tasks
    .map((k) => {
      const arr = arrivals.find((a) => a.roomId === k.roomId);
      const stay = inHouse.find((s) => s.roomId === k.roomId);
      const blk = blocks.find((b) => b.roomId === k.roomId);
      return {
        id: k.id,
        roomId: k.roomId,
        room: k.room.number,
        floor: k.room.floor,
        roomType: k.room.roomType.name,
        roomStatus: blk ? ("MAINTENANCE" as const) : k.room.housekeepingStatus,
        type: k.type,
        priority: k.priority,
        status: k.status,
        notes: k.notes,
        startedAt: k.startedAt?.toISOString() ?? null,
        arrival: arr ? { when: toISO(arr.checkIn) === today ? "today" : "tomorrow", eta: arr.arrivalTime } : null,
        occupancy: stay ? (toISO(stay.checkOut) <= today ? "Departing" : "Occupied") : "Vacant",
        blockReason: blk?.reason ?? null,
      };
    })
    .sort((a, b) => {
      const ar = (x: HkTask) => (x.arrival ? (x.arrival.when === "today" ? 0 : 1) : 2);
      return ar(a) - ar(b) || prioRank[a.priority] - prioRank[b.priority] || a.room.localeCompare(b.room);
    });

  return (
    <>
      <DeniedNotice show={sp.denied === "1"} />
      <HousekeepingQueue tasks={items} doneToday={done} today={today} userName={user.name} />
    </>
  );
}
