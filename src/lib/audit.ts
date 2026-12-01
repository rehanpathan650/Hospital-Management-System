import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

/**
 * Audit entry: actor, action, record id, timestamp (createdAt) and outcome.
 * `details` must hold identifiers and codes only — never clinical content
 * (note text, result values, diagnoses) or contact details.
 */
export async function audit(
  tx: Tx,
  entry: {
    userId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    reason?: string | null;
    outcome?: "success" | "denied" | "failed";
    details?: Prisma.InputJsonValue;
  },
) {
  await tx.auditLog.create({ data: { ...entry, outcome: entry.outcome ?? "success", reason: entry.reason ?? null } });
}
