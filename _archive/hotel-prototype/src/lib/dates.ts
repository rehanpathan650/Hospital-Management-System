/**
 * Hotel dates are calendar dates (no time), handled as "YYYY-MM-DD" strings.
 * Stays are half-open: [checkIn, checkOut). Postgres DATE values arrive as
 * Date objects at 00:00 UTC, so we always read them with UTC getters.
 */

export const HOTEL_TZ = "Asia/Kolkata";

export type ISODate = string;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(v: unknown): v is ISODate {
  if (typeof v !== "string" || !ISO_RE.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && toISO(d) === v;
}

export function toISO(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function fromISO(s: ISODate): Date {
  return new Date(s + "T00:00:00Z");
}

/** Today's date at the hotel (Asia/Kolkata by default). */
export function hotelToday(tz: string = HOTEL_TZ, now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts; // en-CA yields YYYY-MM-DD
}

export function hotelNowTime(tz: string = HOTEL_TZ, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(now);
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);
}

export function nightsBetween(checkIn: ISODate, checkOut: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = checkIn; d < checkOut; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Half-open overlap test: [a1,a2) ∩ [b1,b2) ≠ ∅ */
export function rangesOverlap(a1: ISODate, a2: ISODate, b1: ISODate, b2: ISODate): boolean {
  return a1 < b2 && b1 < a2;
}

export function fmtDate(s: ISODate, style: "short" | "long" | "day" | "weekday" = "short"): string {
  const d = fromISO(s);
  const opts: Intl.DateTimeFormatOptions =
    style === "long"
      ? { weekday: "short", day: "numeric", month: "short", year: "numeric" }
      : style === "day"
        ? { day: "numeric" }
        : style === "weekday"
          ? { weekday: "short" }
          : { day: "numeric", month: "short" };
  return new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" }).format(d);
}

export function fmtDateTime(d: Date | null | undefined, tz: string = HOTEL_TZ): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: tz,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
