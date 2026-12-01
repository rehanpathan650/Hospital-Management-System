import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/services";
import { fromISO, hotelToday, toISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { RoomsManager } from "@/components/rooms/manager";

export const metadata = { title: "Rooms" };
export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const user = await requirePage("rooms.view");
  const settings = await getSettings();
  const today = hotelToday(settings.timezone);
  const t = fromISO(today);
  const [types, rooms, blocks, inHouse] = await Promise.all([
    prisma.roomType.findMany({ orderBy: { baseRate: "asc" }, include: { _count: { select: { rooms: true } } } }),
    prisma.room.findMany({ include: { roomType: true }, orderBy: [{ floor: "asc" }, { number: "asc" }] }),
    prisma.maintenanceBlock.findMany({ where: { active: true, endDate: { gt: t } }, orderBy: { startDate: "asc" } }),
    prisma.reservation.findMany({ where: { status: "CHECKED_IN" }, select: { roomId: true, checkOut: true } }),
  ]);
  return (
    <>
      <PageHeader eyebrow="Inventory" title="Rooms" />
      <RoomsManager
        today={today}
        canManage={can(user.role, "rooms.manage")}
        canBlock={can(user.role, "maintenance.manage")}
        types={types.map((x) => ({ id: x.id, code: x.code, name: x.name, description: x.description, capacity: x.capacity, baseRate: x.baseRate, amenities: x.amenities, rooms: x._count.rooms }))}
        rooms={rooms.map((r) => {
          const stay = inHouse.find((s) => s.roomId === r.id);
          const blk = blocks.find((b) => b.roomId === r.id && toISO(b.startDate) <= today);
          return {
            id: r.id,
            number: r.number,
            floor: r.floor,
            typeId: r.roomTypeId,
            typeName: r.roomType.name,
            hk: r.housekeepingStatus,
            active: r.active,
            notes: r.notes,
            occupancy: stay ? (toISO(stay.checkOut) <= today ? "Departing" : "Occupied") : "Vacant",
            outOfOrder: !!blk,
            assignable: !stay && !blk && r.active && (r.housekeepingStatus === "CLEAN" || r.housekeepingStatus === "INSPECTED"),
          };
        })}
        blocks={blocks.map((b) => ({ id: b.id, roomId: b.roomId, start: toISO(b.startDate), end: toISO(b.endDate), reason: b.reason, room: rooms.find((r) => r.id === b.roomId)?.number ?? "" }))}
      />
    </>
  );
}
