/**
 * Money is stored and computed as integer paise (minor units).
 * Never use floating point for amounts: parse strings directly into paise.
 */

export function formatMoney(paise: number, opts: { sign?: boolean } = {}): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const fraction = String(abs % 100).padStart(2, "0");
  // Indian digit grouping: 12,34,567
  const s = String(rupees);
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + last3 : last3;
  const body = `₹${grouped}.${fraction}`;
  if (negative) return `−${body}`;
  return opts.sign && paise > 0 ? `+${body}` : body;
}

/** Parse a user-entered rupee amount ("1,250.5") into paise without floats. */
export function parseRupees(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const raw = String(input).replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? paise : null;
}

/** Tax in paise for an amount (paise) at a rate in basis points, rounded half away from zero. */
export function taxFor(amountPaise: number, bps: number): number {
  const num = amountPaise * bps;
  const q = Math.trunc(num / 10000);
  const r = num - q * 10000;
  if (Math.abs(r) * 2 >= 10000) return q + Math.sign(num);
  return q;
}

export function bpsToPercent(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)}%`;
}

export function percentToBps(input: string): number | null {
  const raw = input.trim().replace("%", "");
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [w, f = ""] = raw.split(".");
  return Number(w) * 100 + Number(f.padEnd(2, "0"));
}
