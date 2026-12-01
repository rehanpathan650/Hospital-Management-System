"use client";

import { X } from "lucide-react";
import { SheetContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ISODate } from "@/lib/dates";
import { fmtDate } from "@/lib/dates";
import { NewReservationForm, type TypeOption } from "./new-form";

export function DraftPanel({
  types,
  rooms,
  roomId,
  checkIn,
  today,
  onClose,
  onCreated,
}: {
  types: TypeOption[];
  rooms: { id: string; number: string; typeId: string }[];
  roomId: string | null;
  checkIn: ISODate;
  today: ISODate;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const room = rooms.find((r) => r.id === roomId);
  return (
    <SheetContent title="New reservation" labelledBy="draft-title">
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 pb-3 pt-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-brass-700">Draft</div>
          <h2 id="draft-title" className="font-serif text-[22px] leading-tight">New reservation</h2>
          <p className="tnum mt-0.5 text-sm text-ink-500">{room ? `Room ${room.number} · ` : ""}from {fmtDate(checkIn, "long")}</p>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Discard draft and close"><X /></Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 scrollbar-thin">
        <NewReservationForm
          compact
          types={types}
          today={today}
          roomTypeOfRoom={(id) => rooms.find((r) => r.id === id)?.typeId}
          initial={{ roomId, checkIn: checkIn < today ? today : checkIn }}
          onCreated={(r) => onCreated(r.id)}
          onCancel={onClose}
        />
      </div>
    </SheetContent>
  );
}
