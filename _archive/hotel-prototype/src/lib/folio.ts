import type { Charge, Payment, HotelSettings } from "@prisma/client";
import { taxFor } from "./money";
import { nightsBetween, type ISODate } from "./dates";

export function roomTaxBps(ratePaise: number, s: Pick<HotelSettings, "roomTaxLowBps" | "roomTaxHighBps" | "roomTaxThreshold">) {
  return ratePaise > s.roomTaxThreshold ? s.roomTaxHighBps : s.roomTaxLowBps;
}

export type Quote = {
  nights: { date: ISODate; rate: number; tax: number }[];
  nightCount: number;
  rate: number;
  taxBps: number;
  subtotal: number;
  tax: number;
  total: number;
};

export function quoteStay(
  checkIn: ISODate,
  checkOut: ISODate,
  ratePaise: number,
  s: Pick<HotelSettings, "roomTaxLowBps" | "roomTaxHighBps" | "roomTaxThreshold">,
): Quote {
  const bps = roomTaxBps(ratePaise, s);
  const nights = nightsBetween(checkIn, checkOut).map((date) => ({ date, rate: ratePaise, tax: taxFor(ratePaise, bps) }));
  const subtotal = nights.reduce((a, n) => a + n.rate, 0);
  const tax = nights.reduce((a, n) => a + n.tax, 0);
  return { nights, nightCount: nights.length, rate: ratePaise, taxBps: bps, subtotal, tax, total: subtotal + tax };
}

export type FolioSummary = {
  roomCharges: number;
  addons: number;
  discounts: number;
  tax: number;
  totalCharges: number;
  paid: number;
  refunded: number;
  balance: number;
  /** Room nights not yet posted (stay not checked in), including tax */
  projectedRoom: number;
  projectedBalance: number;
};

export function summarizeFolio(
  charges: Pick<Charge, "type" | "amount" | "taxAmount" | "void">[],
  payments: Pick<Payment, "kind" | "amount">[],
  projectedRoom = 0,
): FolioSummary {
  let roomCharges = 0, addons = 0, discounts = 0, tax = 0;
  for (const c of charges) {
    if (c.void) continue;
    if (c.type === "ROOM") roomCharges += c.amount;
    else if (c.type === "ADDON") addons += c.amount;
    else discounts += c.amount;
    tax += c.taxAmount;
  }
  let paid = 0, refunded = 0;
  for (const p of payments) {
    if (p.kind === "PAYMENT") paid += p.amount;
    else refunded += p.amount;
  }
  const totalCharges = roomCharges + addons + discounts + tax;
  const balance = totalCharges - paid + refunded;
  return {
    roomCharges,
    addons,
    discounts,
    tax,
    totalCharges,
    paid,
    refunded,
    balance,
    projectedRoom,
    projectedBalance: balance + projectedRoom,
  };
}
