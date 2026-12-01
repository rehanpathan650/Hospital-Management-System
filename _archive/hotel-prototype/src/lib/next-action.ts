import type { HousekeepingStatus, ReservationStatus } from "@prisma/client";
import { diffDays, type ISODate } from "./dates";

export type NextActionKind = "confirm" | "assign" | "checkin" | "payment" | "checkout" | "invoice" | "none";

export type NextAction = {
  kind: NextActionKind;
  label: string;
  /** Present when the natural next step can't be taken yet. */
  blocked?: string;
  hint?: string;
};

export function nextActionFor(r: {
  status: ReservationStatus;
  checkIn: ISODate;
  checkOut: ISODate;
  roomNumber: string | null;
  roomStatus: HousekeepingStatus | null;
  roomBlocked: boolean;
  balance: number;
  today: ISODate;
}): NextAction {
  switch (r.status) {
    case "TENTATIVE":
      return { kind: "confirm", label: "Confirm booking", hint: "Tentative holds count against inventory until confirmed or cancelled." };
    case "CONFIRMED": {
      if (!r.roomNumber) return { kind: "assign", label: "Assign room", hint: r.checkIn <= r.today ? "Arriving today — pick a clean room." : undefined };
      if (r.roomBlocked) return { kind: "assign", label: "Assign room", blocked: `Room ${r.roomNumber} is out of order. Move the guest to another room.` };
      if (r.checkIn > r.today) {
        const d = diffDays(r.today, r.checkIn);
        return { kind: "none", label: `Arrives in ${d} day${d === 1 ? "" : "s"}`, hint: "Check-in opens on the arrival date." };
      }
      if (r.roomStatus !== "CLEAN" && r.roomStatus !== "INSPECTED") {
        return {
          kind: "checkin",
          label: "Check in",
          blocked: `Room ${r.roomNumber} is ${r.roomStatus === "IN_PROGRESS" ? "being cleaned" : "dirty"}. Wait for housekeeping or assign a clean room.`,
        };
      }
      return { kind: "checkin", label: "Check in" };
    }
    case "CHECKED_IN":
      if (r.balance > 0) return { kind: "payment", label: "Record payment", hint: r.checkOut <= r.today ? "Departing today — settle before check-out." : undefined };
      return { kind: "checkout", label: "Check out", hint: r.checkOut > r.today ? "Early departure: unused nights will be released." : undefined };
    case "CHECKED_OUT":
      return { kind: "invoice", label: "Print invoice" };
    default:
      return { kind: "none", label: "Closed" };
  }
}
