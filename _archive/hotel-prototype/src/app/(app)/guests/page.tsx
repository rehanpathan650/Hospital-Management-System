import Link from "next/link";
import { Search, Crown } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toISO, fmtDate } from "@/lib/dates";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Input } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Guests" };
export const dynamic = "force-dynamic";

export default async function GuestsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePage("guest.view");
  const { q = "" } = await searchParams;
  const term = q.trim();
  const guests = await prisma.guest.findMany({
    where: term
      ? {
          OR: [
            { firstName: { contains: term, mode: "insensitive" } },
            { lastName: { contains: term, mode: "insensitive" } },
            { phone: { contains: term.replace(/\s/g, "") } },
            { phone: { contains: term } },
            { email: { contains: term, mode: "insensitive" } },
            { reservations: { some: { code: { contains: term.toUpperCase() } } } },
          ],
        }
      : undefined,
    include: { reservations: { orderBy: { checkIn: "desc" }, take: 1, select: { checkIn: true, status: true } }, _count: { select: { reservations: true } } },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 100,
  });
  return (
    <>
      <PageHeader eyebrow="Guests" title="Guest directory" />
      <form className="flex gap-2 border-b border-line px-4 py-3 md:px-6" role="search">
        <div className="relative max-w-lg flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-400" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Search by name, phone, email or reservation ID" aria-label="Search guests" className="pl-8" autoFocus />
        </div>
        <Button type="submit">Search</Button>
      </form>
      <div className="px-4 py-4 md:px-6">
        {guests.length === 0 ? (
          <EmptyState title="No guests found">Check the spelling, or search by phone number or reservation ID.</EmptyState>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {guests.map((g) => (
              <li key={g.id}>
                <Link href={`/guests/${g.id}`} className="block rounded-lg border border-line bg-ivory-50 px-4 py-3 transition-colors hover:border-ink-400">
                  <div className="truncate font-medium">{g.vip && <Crown className="mr-1 inline size-3.5 text-brass-500" aria-label="VIP" />}{g.firstName} {g.lastName}</div>
                  <div className="tnum truncate text-sm text-ink-500">{g.phone}{g.email ? ` · ${g.email}` : ""}</div>
                  <div className="mt-1 text-xs text-ink-500">{g._count.reservations} stay{g._count.reservations === 1 ? "" : "s"}{g.reservations[0] ? ` · last ${fmtDate(toISO(g.reservations[0].checkIn))}` : ""}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
