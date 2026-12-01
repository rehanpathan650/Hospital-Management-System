import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { toISO, fmtDate, diffDays } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { summarizeFolio } from "@/lib/folio";
import { PageHeader } from "@/components/page-header";
import { ResStatus } from "@/components/status";
import { Button } from "@/components/ui/button";
import { GuestEditor } from "@/components/guest-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Guest" };

export default async function GuestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage("guest.view");
  const { id } = await params;
  const g = await prisma.guest.findUnique({
    where: { id },
    include: { reservations: { orderBy: { checkIn: "desc" }, include: { room: true, roomType: true, charges: true, payments: true } } },
  });
  if (!g) notFound();
  const billing = can(user.role, "billing.view");
  const stays = g.reservations.filter((r) => r.status === "CHECKED_OUT" || r.status === "CHECKED_IN");
  const nights = stays.reduce((a, r) => a + diffDays(toISO(r.checkIn), toISO(r.checkOut)), 0);
  const spend = stays.reduce((a, r) => a + summarizeFolio(r.charges, r.payments).totalCharges, 0);
  return (
    <>
      <PageHeader eyebrow="Guest" title={`${g.firstName} ${g.lastName}`}>
        <Button asChild variant="primary"><Link href={`/reservations/new`}>New booking</Link></Button>
      </PageHeader>
      <div className="grid gap-5 px-4 py-5 md:px-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <GuestEditor
          canEdit={can(user.role, "guest.manage")}
          guest={{ id: g.id, firstName: g.firstName, lastName: g.lastName, phone: g.phone, email: g.email ?? "", idType: g.idType ?? "", idNumber: g.idNumber ?? "", address: g.address ?? "", nationality: g.nationality, notes: g.notes, vip: g.vip }}
        />
        <section aria-labelledby="sh" className="flex flex-col gap-3">
          <div className="tnum flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <span><strong className="text-lg">{stays.length}</strong> stays</span>
            <span><strong className="text-lg">{nights}</strong> nights</span>
            {billing && <span><strong className="text-lg">{formatMoney(spend)}</strong> lifetime spend</span>}
          </div>
          <h2 id="sh" className="font-serif text-xl">Stay history</h2>
          {g.reservations.length === 0 ? <p className="text-sm text-ink-500">No reservations yet.</p> : (
            <ul className="flex flex-col gap-2">
              {g.reservations.map((r) => (
                <li key={r.id}>
                  <Link href={`/reservations/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-line bg-ivory-50 px-4 py-2.5 hover:border-ink-400">
                    <span className="font-mono text-xs text-ink-500">{r.code}</span>
                    <span className="tnum text-sm">{fmtDate(toISO(r.checkIn), "long")} → {fmtDate(toISO(r.checkOut))}</span>
                    <span className="text-sm text-ink-700">{r.room ? `Room ${r.room.number}` : "Unassigned"} · {r.roomType.name}</span>
                    <ResStatus status={r.status} className="ml-auto" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
