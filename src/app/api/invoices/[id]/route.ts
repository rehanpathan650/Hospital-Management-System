import { NextResponse } from "next/server";
import { requireCap } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { toActionError } from "@/lib/errors";
import { invoiceWithSummary } from "@/lib/hms";

/** GET /api/invoices/:id — billing data only (no clinical content). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireCap("billing.view", "api:/invoices");
    const { id } = await params;
    const { inv, summary } = await invoiceWithSummary(id);
    await audit(prisma, { userId: user.id, action: "INVOICE_VIEWED", entityType: "Invoice", entityId: id, details: { via: "api" } });
    return NextResponse.json({ invoice: { id: inv.id, number: inv.number, status: inv.status }, lines: inv.lines, payments: inv.payments, summary });
  } catch (e) {
    const r = toActionError(e);
    return NextResponse.json({ error: r.error }, { status: r.status ?? 500 });
  }
}
