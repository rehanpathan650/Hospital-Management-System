-- CreateIndex
CREATE INDEX "Appointment_patientId_date_idx" ON "Appointment"("patientId", "date");

-- CreateIndex
CREATE INDEX "Encounter_patientId_startedAt_idx" ON "Encounter"("patientId", "startedAt");

-- CreateIndex
CREATE INDEX "Invoice_patientId_idx" ON "Invoice"("patientId");

-- CreateIndex
CREATE INDEX "LabOrder_patientId_idx" ON "LabOrder"("patientId");

-- CreateIndex
CREATE INDEX "Patient_createdAt_id_idx" ON "Patient"("createdAt" DESC, "id");

-- CreateIndex
CREATE INDEX "Patient_dob_idx" ON "Patient"("dob");

-- CreateIndex
CREATE INDEX "Prescription_patientId_idx" ON "Prescription"("patientId");


-- Substring search (name / MRN / phone digits) at volume. Added after EXPLAIN on 200k fictional
-- patients showed sequential scans of 360–560 ms. Trigram indexes serve ILIKE '%term%' for terms of 3+ chars.
-- Kept in raw SQL because Prisma cannot express operator classes on expressions.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "patient_first_name_trgm" ON "Patient" USING gin ("firstName" gin_trgm_ops);
CREATE INDEX "patient_last_name_trgm" ON "Patient" USING gin ("lastName" gin_trgm_ops);
CREATE INDEX "patient_mrn_trgm" ON "Patient" USING gin ("mrn" gin_trgm_ops);
CREATE INDEX "patient_phone_digits_trgm" ON "Patient" USING gin ((regexp_replace("phone", '[^0-9]', '', 'g')) gin_trgm_ops);
