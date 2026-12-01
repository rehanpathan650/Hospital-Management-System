import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

export async function audit(
  tx: Tx,
  entry: {
    userId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    reason?: string | null;
    details?: Prisma.InputJsonValue;
  },
) {
  await tx.auditLog.create({ data: { ...entry, reason: entry.reason ?? null } });
}
