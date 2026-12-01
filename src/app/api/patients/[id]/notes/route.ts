import { NextResponse } from "next/server";
import { requireCap } from "@/lib/auth";
import { toActionError } from "@/lib/errors";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";

/** GET /api/patients/:id/notes — clinical notes. Doctors and nurses only; every read is audited. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireCap("notes.view", "api:/patients/notes");
    const { id } = await params;
    const notes = await prisma.clinicalNote.findMany({
      where: { encounter: { patientId: id } },
      include: { amendments: true, encounter: { select: { id: true, type: true, startedAt: true } } },
      orderBy: { createdAt: "desc" },
    });
    await audit(prisma, { userId: user.id, action: "NOTES_ACCESSED", entityType: "Patient", entityId: id, details: { via: "api", count: notes.length } });
    return NextResponse.json({ notes }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const r = toActionError(e);
    return NextResponse.json({ error: r.error }, { status: r.status ?? 500 });
  }
}
