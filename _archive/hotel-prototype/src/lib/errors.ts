import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { AuthError } from "./auth";

export class DomainError extends Error {
  constructor(message: string, public code: string = "DOMAIN") {
    super(message);
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; code?: string; status?: number };

/** Translate database / validation / permission errors into staff-readable messages. */
export function toActionError(err: unknown): { ok: false; error: string; code?: string; status?: number } {
  if (err instanceof AuthError) return { ok: false, error: err.message, code: "AUTH", status: err.status };
  if (err instanceof DomainError) return { ok: false, error: err.message, code: err.code, status: 409 };
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return { ok: false, error: first ? `${first.path.join(".") || "Input"}: ${first.message}` : "Invalid input", code: "VALIDATION", status: 400 };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/reservation_no_room_overlap|23P01/.test(msg) && !/maintenance_no_overlap/.test(msg)) {
    return { ok: false, error: "That room is already booked for some of those nights. Pick another room or dates.", code: "OVERLAP", status: 409 };
  }
  if (/maintenance_no_overlap/.test(msg)) {
    return { ok: false, error: "A maintenance block already covers those dates.", code: "OVERLAP", status: 409 };
  }
  if (/ROOM_UNDER_MAINTENANCE/.test(msg)) {
    return { ok: false, error: "That room is out of order for those dates and can't be assigned.", code: "MAINTENANCE", status: 409 };
  }
  if (/MAINTENANCE_OVERLAPS_STAY/.test(msg)) {
    return { ok: false, error: "A guest is booked in that room during those dates. Move the stay first.", code: "MAINTENANCE", status: 409 };
  }
  if (/reservation_dates_valid/.test(msg)) {
    return { ok: false, error: "Departure must be after arrival.", code: "VALIDATION", status: 400 };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    return { ok: false, error: "That value is already in use.", code: "UNIQUE", status: 409 };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
    return { ok: false, error: "Record not found. It may have been changed by someone else.", code: "NOT_FOUND", status: 404 };
  }
  console.error(err);
  return { ok: false, error: "Something went wrong. Nothing was saved — please try again.", code: "UNKNOWN", status: 500 };
}
