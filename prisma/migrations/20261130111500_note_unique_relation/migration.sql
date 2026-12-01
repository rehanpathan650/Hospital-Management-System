-- Replace the hand-written unique index with Prisma's named one (same guarantee).
DROP INDEX IF EXISTS clinicalnote_encounter_unique;
CREATE UNIQUE INDEX "ClinicalNote_encounterId_key" ON "ClinicalNote"("encounterId");
