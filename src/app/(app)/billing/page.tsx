import Link from "next/link";
import { Search } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/hms";
import { summarizeInvoice } from "@/lib/billing";
import { formatMoney } from "@/lib/money";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Chip, INVOICE } from "@/components/status";
import { cn } from "@/lib/utils";

export const metadata = { title: "Billing" };
export const dynamic = "force-dynamic";

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ q?: string; tab?: string }> }) {
  await requirePage("billing.view");
  const sp = await searchParams;
  const s = await getSettings();
  const q = (sp.q ?? "").trim();
  const tab = sp.tab === "all" ? "all" : sp.tab === "payments" ? "payments" : "open";
  const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: s.timezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const invoices = await prisma.invoice.findMany({
    where: {
      ...(tab === "open" ? { status: "OPEN" } : {}),
      ...(q ? { OR: [{ number: { contains: q.toUpperCase() } }, { patient: { mrn: { contains: q.toUpperCase() } } }, { patient: { firstName: { contains: q, mode: "insensitive" } } }, { patient: { lastName: { contains: q, mode: "insensitive" } } }] } : {}),
    },
    include: { patient: true, lines: true, payments: true, encounter: { include: { doctor: { include: { user: true } } } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const payments = tab === "payments" ? await prisma.payment.findMany({ include: { invoice: { include: { patient: true } } }, orderBy: { createdAt: "desc" }, take: 60 }) : [];
  const rows = invoices.map((i) => ({ i, s: summarizeInvoice(i.lines, i.payments) }));
  // Day book: what is owed now, and what came in / went out today (facility time zone).
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: s.timezone });
  const todayKey = dayKey.format(new Date());
  const [openInvoices, recent] = await Promise.all([
    prisma.invoice.findMany({ where: { status: "OPEN" }, select: { lines: true, payments: true } }),
    prisma.payment.findMany({ where: { createdAt: { gte: new Date(Date.now() - 36 * 3600_000) } }, select: { amount: true, kind: true, createdAt: true } }),
  ]);
  // Inpatient deposits are taken before charges post, so an open invoice can hold credit. Keep owed and held apart.
  const balances = openInvoices.map((i) => summarizeInvoice(i.lines, i.payments).balance);
  const outstanding = balances.filter((b) => b > 0).reduce((t, b) => t + b, 0);
  const owing = balances.filter((b) => b > 0).length;
  const advances = -balances.filter((b) => b < 0).reduce((t, b) => t + b, 0);
  const todays = recent.filter((p) => dayKey.format(p.createdAt) === todayKey);
  const collected = todays.filter((p) => p.kind === "PAYMENT").reduce((t, p) => t + p.amount, 0);
  const refunded = todays.filter((p) => p.kind === "REFUND").reduce((t, p) => t + p.amount, 0);
  const ageDays = (d: Date) => Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000));

  return (
    <>
      <PageHeader eyebrow="Billing desk" title="Invoices and payments" />
      <dl aria-label="Day book" className="grid grid-cols-1 bg-navy-900 text-white sm:grid-cols-3">
        <div className="px-4 py-3 md:px-8"><dt className="text-sm text-navy-300">Outstanding now</dt><dd className="token-face tnum text-[28px] leading-tight">{formatMoney(outstanding)} <span className="font-sans text-sm font-normal text-navy-300">on {owing} invoices</span></dd>{advances > 0 && <dd className="text-sm text-navy-300">Advances held: <span className="token-face tnum text-white">{formatMoney(advances)}</span></dd>}</div>
        <div className="border-t border-navy-800 px-4 py-3 sm:border-l sm:border-t-0 md:px-8"><dt className="text-sm text-navy-300">Collected today</dt><dd className="token-face tnum text-[28px] leading-tight text-teal-100">{formatMoney(collected)} <span className="font-sans text-sm font-normal text-navy-300">{todays.filter((p) => p.kind === "PAYMENT").length} receipts</span></dd></div>
        <div className="border-t border-navy-800 px-4 py-3 sm:border-l sm:border-t-0 md:px-8"><dt className="text-sm text-navy-300">Refunded today</dt><dd className="token-face tnum text-[28px] leading-tight">{formatMoney(refunded)}</dd></div>
      </dl>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 md:px-6">
        <nav className="flex gap-1" aria-label="Billing views">
          {[["open", "Balance due"], ["all", "All invoices"], ["payments", "Payments & receipts"]].map(([k, l]) => (
            <Link key={k} href={`/billing?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={cn("rounded-md px-3 py-1.5 text-sm font-medium", tab === k ? "bg-navy-900 text-white" : "hover:bg-paper-200")}>{l}</Link>
          ))}
        </nav>
        <form className="relative ml-auto w-full max-w-xs" role="search">
          <input type="hidden" name="tab" value={tab} />
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Invoice no., MRN or name" aria-label="Search invoices" className="pl-8" />
        </form>
      </div>
      <div className="px-4 py-4 md:px-6">
        {tab === "payments" ? (
          <div className="overflow-x-auto rounded-lg border border-line bg-paper-50">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-500"><th className="px-4 py-2 font-medium">Receipt</th><th className="font-medium">When</th><th className="font-medium">Patient</th><th className="font-medium">Method</th><th className="px-4 text-right font-medium">Amount</th></tr></thead>
              <tbody className="tnum">
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2"><Link href={`/print/receipt/${p.id}`} target="_blank" className="font-mono text-xs hover:underline">{p.receiptNumber}</Link></td>
                    <td>{fmt.format(p.createdAt)}</td>
                    <td><Link href={`/billing/${p.invoiceId}`} className="hover:underline">{p.invoice.patient.firstName} {p.invoice.patient.lastName}</Link></td>
                    <td>{p.method.replace("_", " ").toLowerCase()}{p.reference ? <span className="ml-1 font-mono text-xs text-ink-500">{p.reference}</span> : null}</td>
                    <td className={cn("px-4 text-right font-medium", p.kind === "REFUND" ? "text-alert" : "text-ok")}>{p.kind === "REFUND" ? "−" : ""}{formatMoney(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={tab === "open" ? "No balances due" : "No invoices"}>{q ? "Try another search." : null}</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line bg-paper-50">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-500"><th className="px-4 py-2 font-medium">Invoice</th><th className="font-medium">Patient</th><th className="font-medium">Encounter</th><th className="text-right font-medium">Total</th><th className="text-right font-medium">Paid</th><th className="text-right font-medium">Balance</th><th className="px-4 font-medium">{tab === "open" ? "Age" : "Status"}</th><th className="px-4"><span className="sr-only">Open</span></th></tr></thead>
              <tbody className="tnum">
                {rows.map(({ i, s }) => (
                  <tr key={i.id} className="border-b border-line last:border-0 hover:bg-paper-200/60">
                    <td className="token-face px-4 py-2.5 text-sm">{i.number}</td>
                    <td className="max-w-[220px] py-2"><span className="block truncate font-semibold">{i.patient.firstName} {i.patient.lastName}</span><span className="text-xs text-ink-500">{i.patient.mrn}</span></td>
                    <td className="py-2 text-ink-700">{i.encounter ? <>{i.encounter.type === "OPD" ? "OPD visit" : "Inpatient"}<span className="block text-xs text-ink-500">{i.encounter.doctor.user.name}</span></> : "—"}</td>
                    <td className="py-2 text-right">{formatMoney(s.total)}</td>
                    <td className="py-2 text-right text-ink-500">{s.paid - s.refunded ? formatMoney(s.paid - s.refunded) : "—"}</td>
                    <td className={cn("token-face py-2 text-right text-base", s.balance > 0 ? "text-ink-900" : "text-ok")}>{s.balance < 0 ? <>{formatMoney(-s.balance)}<span className="block font-sans text-xs font-semibold">advance</span></> : formatMoney(s.balance)}</td>
                    <td className="px-4 py-2">{tab === "open" ? <span className={cn("tnum text-sm", ageDays(i.createdAt) >= 7 ? "font-semibold text-alert" : ageDays(i.createdAt) >= 2 ? "font-semibold text-warn" : "text-ink-500")}>{ageDays(i.createdAt) === 0 ? "Today" : `${ageDays(i.createdAt)} d`}</span> : <Chip s={INVOICE[i.status]} />}</td>
                    <td className="px-4 py-2 text-right"><Button size="sm" variant={s.balance > 0 ? "primary" : "secondary"} asChild><Link href={`/billing/${i.id}`}>{s.balance > 0 ? "Collect" : "Open"}</Link></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
