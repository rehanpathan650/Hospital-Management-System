-- Security & integrity: login throttle, session idle tracking, audit outcome,
-- idempotency keys for payments, dispensing and bed moves.
-- (Prisma diff proposed dropping appointment_token_unique; it is a hand-written safeguard and is kept.)

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "outcome" TEXT NOT NULL DEFAULT 'success';

-- AlterTable
ALTER TABLE "BedAssignment" ADD COLUMN     "requestKey" TEXT;

-- AlterTable
ALTER TABLE "Dispensation" ADD COLUMN     "requestKey" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "idempotencyKey" TEXT;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "LoginThrottle" (
    "key" TEXT NOT NULL,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMP(3),

    CONSTRAINT "LoginThrottle_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "BedAssignment_requestKey_key" ON "BedAssignment"("requestKey");

-- CreateIndex
CREATE INDEX "BedAssignment_bedId_idx" ON "BedAssignment"("bedId");

-- CreateIndex
CREATE UNIQUE INDEX "Dispensation_requestKey_key" ON "Dispensation"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

