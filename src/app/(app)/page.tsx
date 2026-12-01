import Link from "next/link";
import { ArrowRight, Activity, BedDouble, FlaskConical, Pill, ReceiptIndianRupee, UserPlus, CalendarPlus, FileWarning, ClipboardList, AlertTriangle } from "lucide-react";
import type { Role } from "@prisma/client";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings, nowHHMM } from "@/lib/hms";
import { addDays, fromISO, hotelToday, fmtDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { summarizeInvoice } from "@/lib/billing";
import { ROLE_LABEL } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DeniedNotice } from "@/components/page-header";

export const metadata = { title: "Home" };
export const dynamic = "force-dynamic";

type Item = { label: string; detail?: string; href: string; tone?: "alert" | "warn" | "ok" };
type Metric = { label: string; value: string | number; href: string };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requirePage("dashboard.view");
  const sp = await searchParams;
  const s = await getSettings();
  const today = hotelToday(s.timezone);
  const t = fromISO(today);
  const now = nowHHMM(s.timezone);
  const role: Role = user.role;
  const metrics: Metric[] = [];
  const items: Item[] = [];
  let quick: React.ReactNode = null;
  /** The single next thing for this role, shown above the list. */
  let lead: { kicker: string; title: string; detail: string; href: string; cta: string; urgent?: boolean } | null = null;
  const mins = (d: Date | null) => (d ? Math.max(0, Math.round((Date.now() - d.getTime()) / 60000)) : 0);
  const dur = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  if (role === "ADMIN" || role === "RECEPTIONIST") {
    const [waiting, booked, late, beds, openInv] = await Promise.all([
      prisma.appointment.count({ where: { date: t, status: "CHECKED_IN" } }),
      prisma.appointment.count({ where: { date: t, status: "BOOKED" } }),
      prisma.appointment.findMany({ where: { date: t, status: "BOOKED", slotTime: { lt: now } }, include: { patient: true, doctor: { include: { user: true } } }, orderBy: { slotTime: "asc" } }),
      prisma.bed.groupBy({ by: ["status"], _count: true }),
      prisma.invoice.count({ where: { status: "OPEN" } }),
    ]);
    const bedCount = (st: string) => beds.find((b) => b.status === st)?._count ?? 0;
    metrics.push({ label: "Waiting now", value: waiting, href: "/opd?status=CHECKED_IN" }, { label: "Yet to arrive", value: booked, href: "/opd?status=BOOKED" }, { label: "Beds available", value: bedCount("AVAILABLE"), href: "/wards" }, { label: "Open invoices", value: openInv, href: "/billing" });
    for (const a of late) items.push({ label: `Token ${a.token}, ${a.patient.firstName} ${a.patient.lastName}`, detail: `Booked for ${a.slotTime} with ${a.doctor.user.name}, not checked in yet`, href: `/opd?open=${a.id}`, tone: "warn" });
    if (role === "RECEPTIONIST") {
      const longest = await prisma.appointment.findFirst({ where: { date: t, status: "CHECKED_IN" }, orderBy: { checkedInAt: "asc" }, include: { patient: true, doctor: { include: { user: true } } } });
      if (longest) lead = { kicker: "Longest wait", title: `Token ${longest.token}, ${longest.patient.firstName} ${longest.patient.lastName}`, detail: `Waiting ${dur(mins(longest.checkedInAt))} for ${longest.doctor.user.name}, ${longest.doctor.room}`, href: `/opd?open=${longest.id}`, cta: "Open in queue", urgent: mins(longest.checkedInAt) >= 30 };
      else if (late[0]) lead = { kicker: "Not arrived", title: `Token ${late[0].token}, ${late[0].patient.firstName} ${late[0].patient.lastName}`, detail: `Booked for ${late[0].slotTime} with ${late[0].doctor.user.name}`, href: `/opd?open=${late[0].id}`, cta: "Open in queue" };
    }
    quick = (
      <>
        <Button asChild variant="primary"><Link href="/patients/new"><UserPlus /> Register patient</Link></Button>
        <Button asChild><Link href="/opd?book=1"><CalendarPlus /> Book appointment</Link></Button>
        <Button asChild><Link href="/opd"><Activity /> Check in</Link></Button>
      </>
    );
  }
  if (role === "DOCTOR") {
    const doc = await prisma.doctor.findUnique({ where: { userId: user.id } });
    if (doc) {
      const [queue, drafts, results, inpatients] = await Promise.all([
        prisma.appointment.findMany({ where: { doctorId: doc.id, date: t, status: { in: ["CHECKED_IN", "IN_CONSULTATION"] } }, include: { patient: true }, orderBy: { token: "asc" } }),
        prisma.clinicalNote.findMany({ where: { status: "DRAFT", encounter: { doctorId: doc.id } }, include: { encounter: { include: { patient: true } } } }),
        prisma.labOrder.findMany({ where: { status: "VERIFIED", verifiedAt: { gte: new Date(Date.now() - 36 * 3600_000) }, encounter: { doctorId: doc.id } }, include: { patient: true, test: true }, orderBy: { verifiedAt: "desc" }, take: 8 }),
        prisma.admission.count({ where: { doctorId: doc.id, status: "ADMITTED" } }),
      ]);
      metrics.push({ label: "In my queue", value: queue.length, href: "/opd?mine=1" }, { label: "Unsigned notes", value: drafts.length, href: drafts[0] ? `/patients/${drafts[0].encounter.patientId}?encounter=${drafts[0].encounterId}#note` : "/opd?mine=1" }, { label: "New results", value: results.length, href: results[0] ? `/patients/${results[0].patientId}#results` : "/opd?mine=1" }, { label: "My inpatients", value: inpatients, href: "/wards" });
      const withMe = queue.find((a) => a.status === "IN_CONSULTATION");
      const nextUp = queue.filter((a) => a.status === "CHECKED_IN").sort((a, b) => (a.checkedInAt?.getTime() ?? 0) - (b.checkedInAt?.getTime() ?? 0))[0];
      if (withMe) lead = { kicker: "With you now", title: `Token ${withMe.token}, ${withMe.patient.firstName} ${withMe.patient.lastName}`, detail: withMe.reason || "Consultation in progress", href: `/patients/${withMe.patientId}#note`, cta: "Open chart" };
      else if (nextUp) lead = { kicker: "Next patient", title: `Token ${nextUp.token}, ${nextUp.patient.firstName} ${nextUp.patient.lastName}`, detail: `Waiting ${dur(mins(nextUp.checkedInAt))}${nextUp.reason ? `. ${nextUp.reason}` : ""}`, href: `/opd?mine=1&open=${nextUp.id}`, cta: "Call in from the queue", urgent: mins(nextUp.checkedInAt) >= 30 };
      for (const a of queue) items.push({ label: `Token ${a.token}, ${a.patient.firstName} ${a.patient.lastName}`, detail: a.status === "IN_CONSULTATION" ? "With you now" : `Waiting since ${a.checkedInAt ? new Intl.DateTimeFormat("en-GB", { timeZone: s.timezone, hour: "2-digit", minute: "2-digit" }).format(a.checkedInAt) : "—"}`, href: `/patients/${a.patientId}`, tone: a.status === "IN_CONSULTATION" ? "ok" : undefined });
      for (const d of drafts) items.push({ label: `Sign the note for ${d.encounter.patient.firstName} ${d.encounter.patient.lastName}`, detail: "Draft consultation note", href: `/patients/${d.encounter.patientId}?encounter=${d.encounterId}#note`, tone: "warn" });
      for (const r of results) items.push({ label: `${r.test.name} for ${r.patient.firstName} ${r.patient.lastName}`, detail: `${r.resultValue} ${r.resultUnit ?? ""}${r.flag ? `, ${r.flag}` : ""}`, href: `/patients/${r.patientId}#results`, tone: r.flag ? "alert" : "ok" });
    }
  }
  if (role === "NURSE") {
    const [waitingVitals, cleaning, tasks, admitted] = await Promise.all([
      prisma.appointment.findMany({ where: { date: t, status: "CHECKED_IN", encounter: { vitals: { none: {} } } }, include: { patient: true }, orderBy: { token: "asc" } }),
      prisma.bed.findMany({ where: { status: "CLEANING" }, orderBy: { statusAt: "asc" } }),
      prisma.handoffTask.count({ where: { status: "OPEN" } }),
      prisma.admission.count({ where: { status: "ADMITTED" } }),
    ]);
    metrics.push({ label: "Need vitals", value: waitingVitals.length, href: "/opd?status=CHECKED_IN" }, { label: "Beds cleaning", value: cleaning.length, href: "/wards?status=CLEANING" }, { label: "Open handoffs", value: tasks, href: "/wards" }, { label: "Inpatients", value: admitted, href: "/wards" });
    for (const a of waitingVitals) items.push({ label: `Record vitals for token ${a.token}, ${a.patient.firstName} ${a.patient.lastName}`, href: `/patients/${a.patientId}#vitals`, tone: "warn" });
    const v0 = [...waitingVitals].sort((a, b) => (a.checkedInAt?.getTime() ?? 0) - (b.checkedInAt?.getTime() ?? 0))[0];
    if (v0) lead = { kicker: "Vitals next", title: `Token ${v0.token}, ${v0.patient.firstName} ${v0.patient.lastName}`, detail: `Checked in ${dur(mins(v0.checkedInAt))} ago, no vitals yet`, href: `/patients/${v0.patientId}#vitals`, cta: "Record vitals", urgent: mins(v0.checkedInAt) >= 30 };
    else if (cleaning[0]) lead = { kicker: "Bed to turn around", title: `Bed ${cleaning[0].label}`, detail: cleaning[0].statusNote ?? "Waiting for cleaning", href: "/wards?status=CLEANING", cta: "Open ward board" };
    for (const b of cleaning) items.push({ label: `Bed ${b.label} pending cleaning`, detail: b.statusNote ?? undefined, href: "/wards?status=CLEANING" });
  }
  if (role === "LAB_TECH" || role === "ADMIN") {
    const counts = await prisma.labOrder.groupBy({ by: ["status"], _count: true, where: { status: { in: ["ORDERED", "SAMPLE_COLLECTED", "PROCESSING"] } } });
    const awaitingVerify = await prisma.labOrder.count({ where: { status: "PROCESSING", resultValue: { not: null } } });
    const c = (st: string) => counts.find((x) => x.status === st)?._count ?? 0;
    if (role === "LAB_TECH") {
      metrics.push({ label: "To collect", value: c("ORDERED"), href: "/lab?status=ORDERED" }, { label: "Collected", value: c("SAMPLE_COLLECTED"), href: "/lab?status=SAMPLE_COLLECTED" }, { label: "Processing", value: c("PROCESSING"), href: "/lab?status=PROCESSING" }, { label: "Awaiting verification", value: awaitingVerify, href: "/lab?status=PROCESSING" });
      const urgent = await prisma.labOrder.findMany({ where: { priority: "Urgent", status: { in: ["ORDERED", "SAMPLE_COLLECTED", "PROCESSING"] } }, include: { test: true, patient: true } });
      for (const o of urgent) items.push({ label: `Urgent: ${o.test.name}`, detail: `${o.patient.mrn}, ${o.status.replace("_", " ").toLowerCase()}`, href: `/lab?status=${o.status}`, tone: "alert" });
      const step: Record<string, string> = { ORDERED: "Collect sample", SAMPLE_COLLECTED: "Start processing", PROCESSING: "Enter and verify result" };
      const openOrders = await prisma.labOrder.findMany({ where: { priority: { not: "Urgent" }, status: { in: ["ORDERED", "SAMPLE_COLLECTED", "PROCESSING"] } }, include: { test: true, patient: true }, orderBy: { orderedAt: "asc" }, take: 8 });
      for (const o of openOrders) items.push({ label: `${step[o.status]}: ${o.test.name}`, detail: `${o.patient.firstName} ${o.patient.lastName}, ordered ${dur(mins(o.orderedAt))} ago`, href: `/lab?status=${o.status}`, tone: mins(o.orderedAt) >= 60 ? "warn" : undefined });
      const oldest = urgent[0] ?? await prisma.labOrder.findFirst({ where: { status: { in: ["ORDERED", "SAMPLE_COLLECTED", "PROCESSING"] } }, orderBy: { orderedAt: "asc" }, include: { test: true, patient: true } });
      if (oldest) lead = { kicker: urgent[0] ? "Urgent order" : "Oldest open order", title: oldest.test.name, detail: `${oldest.patient.firstName} ${oldest.patient.lastName}, ${oldest.status.replace("_", " ").toLowerCase()}, ordered ${dur(mins(oldest.orderedAt))} ago`, href: `/lab?status=${oldest.status}`, cta: "Open lab queue", urgent: !!urgent[0] || mins(oldest.orderedAt) >= 60 };
    } else if (awaitingVerify) items.push({ label: `${plural(awaitingVerify, "lab result", "lab results")} waiting for verification`, href: "/lab?status=PROCESSING", tone: "warn" });
  }
  if (role === "PHARMACIST" || role === "ADMIN") {
    const [pending, batches] = await Promise.all([
      prisma.prescription.count({ where: { status: "AUTHORIZED" } }),
      prisma.drugBatch.findMany({ where: { quantity: { gt: 0 } }, include: { drug: true } }),
    ]);
    const soon = batches.filter((b) => b.expiry <= fromISO(addDays(today, 60)));
    const totals = new Map<string, { name: string; qty: number }>();
    for (const b of batches) totals.set(b.drugId, { name: `${b.drug.name} ${b.drug.strength}`, qty: (totals.get(b.drugId)?.qty ?? 0) + b.quantity });
    const low = [...totals.values()].filter((x) => x.qty < 50);
    if (role === "PHARMACIST") {
      metrics.push({ label: "To dispense", value: pending, href: "/pharmacy" }, { label: "Low stock", value: low.length, href: "/pharmacy?tab=stock" }, { label: "Expiring ≤60d", value: soon.length, href: "/pharmacy?tab=stock" });
      const firstRx = await prisma.prescription.findFirst({ where: { status: "AUTHORIZED" }, orderBy: { authorizedAt: "asc" }, include: { patient: true, items: true } });
      if (firstRx) lead = { kicker: "Next to dispense", title: `${firstRx.patient.firstName} ${firstRx.patient.lastName}`, detail: `${plural(firstRx.items.length, "item", "items")}, waiting ${dur(mins(firstRx.authorizedAt))}`, href: "/pharmacy", cta: "Open dispensing", urgent: mins(firstRx.authorizedAt) >= 30 };
      for (const l of low) items.push({ label: `Low stock: ${l.name}`, detail: `${l.qty} units left`, href: "/pharmacy?tab=stock", tone: "warn" });
      // Already-expired batches first, with the action they need.
      for (const b of [...soon].sort((x, y) => x.expiry.getTime() - y.expiry.getTime())) items.push(b.expiry < t
        ? { label: `Expired: ${b.drug.name} ${b.drug.strength}, batch ${b.batchNo}`, detail: `Expired ${fmtDate(b.expiry.toISOString().slice(0, 10))}. Remove the ${b.quantity} units from stock`, href: "/pharmacy?tab=stock", tone: "alert" }
        : { label: `Expiring: ${b.drug.name} ${b.drug.strength}, batch ${b.batchNo}`, detail: `Expires ${fmtDate(b.expiry.toISOString().slice(0, 10))}, ${b.quantity} units`, href: "/pharmacy?tab=stock", tone: "alert" });
      // Expired stock outranks low stock.
      items.sort((x, y) => (x.tone === "alert" ? 0 : x.tone === "warn" ? 1 : 2) - (y.tone === "alert" ? 0 : y.tone === "warn" ? 1 : 2));
    } else if (pending) items.push({ label: `${plural(pending, "prescription", "prescriptions")} waiting to be dispensed`, href: "/pharmacy" });
  }
  if (role === "BILLING" || role === "ADMIN") {
    const open = await prisma.invoice.findMany({ where: { status: "OPEN" }, include: { lines: true, payments: true, patient: true } });
    const rows = open.map((i) => ({ i, s: summarizeInvoice(i.lines, i.payments) })).filter((x) => x.s.balance > 0).sort((a, b) => b.s.balance - a.s.balance);
    const due = rows.reduce((a, r) => a + r.s.balance, 0);
    const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: s.timezone });
    const recentPay = await prisma.payment.findMany({ where: { kind: "PAYMENT", createdAt: { gte: new Date(Date.now() - 36 * 3600_000) } }, select: { amount: true, createdAt: true } });
    const collected = { _sum: { amount: recentPay.filter((p) => dayKey.format(p.createdAt) === today).reduce((a, p) => a + p.amount, 0) } };
    if (role === "BILLING") {
      metrics.push({ label: "Unpaid invoices", value: rows.length, href: "/billing" }, { label: "Outstanding", value: formatMoney(due), href: "/billing" }, { label: "Collected today", value: formatMoney(collected._sum.amount ?? 0), href: "/billing?tab=payments" });
      // Same ageing rule as the billing desk: amber from 2 days, red from a week. Fresh bills are routine.
      for (const r of rows.slice(0, 10)) {
        const days = Math.floor((Date.now() - r.i.createdAt.getTime()) / 86_400_000);
        items.push({ label: `${r.i.number}, ${r.i.patient.firstName} ${r.i.patient.lastName}`, detail: `${formatMoney(r.s.balance)} due, ${days === 0 ? "raised today" : `${days} ${days === 1 ? "day" : "days"} old`}`, href: `/billing/${r.i.id}`, tone: days >= 7 ? "alert" : days >= 2 ? "warn" : undefined });
      }
      if (rows[0]) lead = { kicker: "Largest balance", title: `${formatMoney(rows[0].s.balance)} from ${rows[0].i.patient.firstName} ${rows[0].i.patient.lastName}`, detail: `Invoice ${rows[0].i.number}`, href: `/billing/${rows[0].i.id}`, cta: "Collect payment" };
    } else metrics.push({ label: "Outstanding", value: formatMoney(due), href: "/billing" });
    quick = quick ?? <Button asChild variant="primary"><Link href="/billing"><ReceiptIndianRupee /> Billing desk</Link></Button>;
  }

  const icons: Partial<Record<Role, React.ReactNode>> = {
    DOCTOR: <Activity className="size-4" aria-hidden />, NURSE: <ClipboardList className="size-4" aria-hidden />, LAB_TECH: <FlaskConical className="size-4" aria-hidden />,
    PHARMACIST: <Pill className="size-4" aria-hidden />, BILLING: <ReceiptIndianRupee className="size-4" aria-hidden />, RECEPTIONIST: <Activity className="size-4" aria-hidden />, ADMIN: <BedDouble className="size-4" aria-hidden />,
  };

  return (
    <div className="flex flex-col">
      <DeniedNotice show={sp.denied === "1"} />
      <header className="flex flex-wrap items-end justify-between gap-3 px-4 pb-4 pt-5 md:px-6">
        <div>
          <div className="mb-1 text-sm font-semibold text-teal-700">{fmtDate(today, "long")}, {now}<span className="font-normal text-ink-500"> — signed in as {ROLE_LABEL[role].toLowerCase()}</span></div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.015em]">Good {Number(now.slice(0, 2)) < 12 ? "morning" : Number(now.slice(0, 2)) < 17 ? "afternoon" : "evening"}, {/^(Dr|Sr|Mr|Mrs|Ms)\.?$/i.test(user.name.split(" ")[0]) ? user.name.split(" ").slice(0, 2).join(" ") : user.name.split(" ")[0]}</h1>
        </div>
        <div className="flex flex-wrap gap-2">{quick}</div>
      </header>
      {/* Work first: the list of things to act on leads; today's counts sit beside it as links into the worklists. */}
      <div className="grid gap-5 px-4 pb-10 md:px-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="todo" className="min-w-0">
          {lead && (
            <Link href={lead.href} className={cn("group mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border-2 p-5 hover:shadow-md", lead.urgent ? "border-alert/50 bg-alert-bg" : "border-teal-600/40 bg-teal-50")}>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm font-bold", lead.urgent ? "text-alert" : "text-teal-700")}>{lead.kicker}</span>
                <span className="mt-0.5 block text-[22px] font-bold leading-tight text-ink-900">{lead.title}</span>
                <span className="mt-1 block text-[15px] text-ink-700">{lead.detail}</span>
              </span>
              <span className={cn("inline-flex h-11 items-center gap-2 rounded-lg px-4 font-bold text-white", lead.urgent ? "bg-alert" : "bg-teal-600 group-hover:bg-teal-700")}>{lead.cta}<ArrowRight className="size-4" aria-hidden /></span>
            </Link>
          )}
          <h2 id="todo" className="mb-3 flex items-baseline gap-2 text-lg font-bold">{icons[role]} Needs your attention <span className="tnum text-base font-semibold text-ink-500">{items.length}</span></h2>
          {items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center text-ink-500">{lead ? "Nothing else needs you right now." : "Nothing waiting on you right now. New work for your role will appear here."}</p>
          ) : (
            <ul className="overflow-hidden rounded-xl border border-line bg-paper-50">
              {items.map((i, k) => (
                <li key={k} className="border-b border-line last:border-0">
                  <Link href={i.href} className={cn("group flex items-center gap-4 border-l-4 px-4 py-3.5 hover:bg-paper-200", i.tone === "alert" ? "border-l-alert" : i.tone === "warn" ? "border-l-warn" : i.tone === "ok" ? "border-l-teal-500" : "border-l-transparent")}>
                    {i.tone === "alert" ? <AlertTriangle className="size-5 shrink-0 text-alert" aria-label="Needs attention" /> : i.tone === "warn" ? <FileWarning className="size-5 shrink-0 text-warn" aria-label="Pending" /> : <ClipboardList className="size-5 shrink-0 text-ink-400" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{i.label}</span>
                      {i.detail && <span className="block truncate text-sm text-ink-500">{i.detail}</span>}
                    </span>
                    <ArrowRight className="size-5 text-ink-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        {metrics.length > 0 && (
          <nav aria-label="Today at a glance" className="self-start overflow-hidden rounded-xl bg-navy-900 text-white">
            <h2 className="px-4 pb-1 pt-4 text-sm font-semibold text-navy-300">Today</h2>
            <ul>
              {metrics.map((m) => (
                <li key={m.label} className="border-t border-navy-800 first:border-t-0">
                  <Link href={m.href} className="group flex items-center justify-between gap-3 px-4 py-3 hover:bg-navy-800">
                    <span className="text-[15px] text-navy-300 group-hover:text-white">{m.label}</span>
                    <span className="token-face tnum text-[26px] leading-none">{m.value}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}
