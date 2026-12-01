import Link from "next/link";
import { ArrowLeft, Cross } from "lucide-react";
import { PrintButton } from "./print-button";

/** Rupees in words, Indian grouping (lakh, crore). Paise are written as "and N paise". */
export function amountInWords(paise: number): string {
  const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const two = (n: number) => (n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? `-${ones[n % 10]}` : ""}`);
  const three = (n: number) => [n >= 100 ? `${ones[Math.floor(n / 100)]} hundred` : "", n % 100 ? two(n % 100) : ""].filter(Boolean).join(" and ");
  const words = (n: number): string => {
    if (n === 0) return "zero";
    const parts: string[] = [];
    const crore = Math.floor(n / 1_00_00_000); n %= 1_00_00_000;
    const lakh = Math.floor(n / 1_00_000); n %= 1_00_000;
    const thousand = Math.floor(n / 1000); n %= 1000;
    if (crore) parts.push(`${words(crore)} crore`);
    if (lakh) parts.push(`${two(lakh)} lakh`);
    if (thousand) parts.push(`${two(thousand)} thousand`);
    if (n) parts.push(three(n));
    return parts.join(" ");
  };
  const abs = Math.abs(Math.trunc(paise));
  const r = Math.floor(abs / 100), p = abs % 100;
  const paiseText = p ? `${two(p)} ${p === 1 ? "paisa" : "paise"}` : "";
  const text = r === 0 && p ? `${paiseText} only` : `${words(r)} ${r === 1 ? "rupee" : "rupees"}${p ? ` and ${paiseText}` : ""} only`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** On-screen toolbar; never printed. */
export function PrintToolbar({ back, backLabel, note }: { back: string; backLabel: string; note: string }) {
  return (
    <div className="no-print sticky top-0 z-10 mb-6 flex flex-wrap items-center gap-3 border-b border-line bg-paper-100/95 px-4 py-3 backdrop-blur">
      <Link href={back} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700 hover:text-ink-900"><ArrowLeft className="size-4" aria-hidden />{backLabel}</Link>
      <span className="text-sm text-ink-500">{note}</span>
      <span className="ml-auto"><PrintButton /></span>
    </div>
  );
}

/** Letterhead shared by invoices and receipts. */
export function Letterhead({ s, compact = false }: { s: { name: string; address: string; phone: string; email: string; gstin: string; registrationNo: string }; compact?: boolean }) {
  return (
    <div className={compact ? "text-center" : "flex items-start gap-3"}>
      <span className={`grid shrink-0 place-items-center rounded-md border-2 border-navy-900 text-navy-900 ${compact ? "mx-auto mb-2 size-9" : "size-11"}`} aria-hidden><Cross className={compact ? "size-5" : "size-6"} /></span>
      <div>
        <p className={`font-display leading-none text-navy-900 ${compact ? "text-[24px]" : "text-[32px]"}`}>{s.name}</p>
        <p className="mt-1.5 text-[12px] leading-snug text-ink-700">{s.address}</p>
        <p className="text-[12px] text-ink-700">{[s.phone, s.email].filter(Boolean).join("  |  ")}</p>
        {(s.gstin || s.registrationNo) && <p className="text-[12px] text-ink-700">{s.gstin && <>GSTIN <span className="token-face">{s.gstin}</span></>}{s.gstin && s.registrationNo && "  |  "}{s.registrationNo && <>Reg. no. {s.registrationNo}</>}</p>}
      </div>
    </div>
  );
}
