import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { today as hotelToday } from "@/lib/services";
import { isISODate } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { NewReservationPage } from "./client";

export const metadata = { title: "New reservation" };

export default async function NewReservation({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePage("reservation.manage");
  const sp = await searchParams;
  const walkIn = sp.walkin === "1";
  const [types, rooms, t] = await Promise.all([
    prisma.roomType.findMany({ orderBy: { baseRate: "asc" } }),
    prisma.room.findMany({ where: { active: true }, select: { id: true, roomTypeId: true } }),
    hotelToday(),
  ]);
  const checkIn = sp.checkIn && isISODate(sp.checkIn) && sp.checkIn >= t ? sp.checkIn : t;
  return (
    <>
      <PageHeader eyebrow={walkIn ? "Front desk" : "Reservations"} title={walkIn ? "Walk-in" : "New reservation"} />
      <div className="mx-auto w-full max-w-2xl px-4 py-5 md:px-6">
        {walkIn && <p className="mb-4 rounded-md border border-brass-300 bg-brass-50 px-3 py-2 text-sm">A walk-in arrives now: pick a clean room, capture ID, and the guest is checked in on save.</p>}
        <NewReservationPage
          walkIn={walkIn}
          today={t}
          checkIn={checkIn}
          roomId={sp.room ?? null}
          types={types.map((x) => ({ id: x.id, name: x.name, code: x.code, baseRate: x.baseRate, capacity: x.capacity }))}
          roomTypes={Object.fromEntries(rooms.map((r) => [r.id, r.roomTypeId]))}
        />
      </div>
    </>
  );
}
