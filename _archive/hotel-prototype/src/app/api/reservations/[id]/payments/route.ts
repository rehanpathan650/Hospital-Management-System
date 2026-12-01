import { NextResponse } from "next/server";
import { requireCap } from "@/lib/auth";
import { toActionError } from "@/lib/errors";
import { recordPayment } from "@/lib/services";
import { parseRupees } from "@/lib/money";

/** POST /api/reservations/:id/payments  { method, amount: "1500.00", reference? } */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireCap("billing.payment");
    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as { method?: string; amount?: string; reference?: string; note?: string };
    const amountPaise = parseRupees(body.amount ?? "");
    if (amountPaise === null) return NextResponse.json({ error: "amount must be a rupee value like 1500.00" }, { status: 400 });
    const p = await recordPayment(user, id, { method: body.method, amountPaise, reference: body.reference, note: body.note });
    return NextResponse.json({ id: p.id }, { status: 201 });
  } catch (e) {
    const r = toActionError(e);
    return NextResponse.json({ error: r.error }, { status: r.status ?? 500 });
  }
}
