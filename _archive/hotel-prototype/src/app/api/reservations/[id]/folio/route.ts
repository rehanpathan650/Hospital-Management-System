import { NextResponse } from "next/server";
import { requireCap } from "@/lib/auth";
import { toActionError } from "@/lib/errors";
import { folioFor } from "@/lib/services";

/** GET /api/reservations/:id/folio — billing data, front desk and managers only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireCap("billing.view");
    const { id } = await params;
    const { reservation, summary } = await folioFor(id);
    return NextResponse.json({
      reservation: { id: reservation.id, code: reservation.code, status: reservation.status },
      summary,
      charges: reservation.charges,
      payments: reservation.payments,
    });
  } catch (e) {
    const r = toActionError(e);
    return NextResponse.json({ error: r.error }, { status: r.status ?? 500 });
  }
}
