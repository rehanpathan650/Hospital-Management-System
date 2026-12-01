import { notFound } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { reservationDetail } from "@/lib/queries";
import { ReservationView } from "@/components/reservation/view";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  return { title: "Reservation" };
}

export default async function ReservationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ do?: string }> }) {
  const user = await requirePage("reservation.view");
  const { id } = await params;
  const sp = await searchParams;
  const r = await reservationDetail(id, { includeBilling: can(user.role, "billing.view") });
  if (!r) notFound();
  return <ReservationView r={r} isManager={user.role === "ADMIN"} initialAction={sp.do ?? null} />;
}
