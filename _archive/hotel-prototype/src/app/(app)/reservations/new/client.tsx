"use client";

import { useRouter } from "next/navigation";
import { NewReservationForm, type TypeOption } from "@/components/reservation/new-form";
import type { ISODate } from "@/lib/dates";

export function NewReservationPage({ walkIn, today, checkIn, roomId, types, roomTypes }: { walkIn: boolean; today: ISODate; checkIn: ISODate; roomId: string | null; types: TypeOption[]; roomTypes: Record<string, string> }) {
  const router = useRouter();
  return (
    <div className="rounded-lg border border-line bg-ivory-50 p-5">
      <NewReservationForm
        walkIn={walkIn}
        today={today}
        types={types}
        roomTypeOfRoom={(id) => roomTypes[id]}
        initial={{ roomId, checkIn }}
        onCreated={(r) => router.push(`/reservations/${r.id}`)}
        onCancel={() => router.back()}
      />
    </div>
  );
}
