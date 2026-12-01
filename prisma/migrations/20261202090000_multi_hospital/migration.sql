-- Multi-hospital (multi-tenant) support. Every record belongs to one hospital;
-- identifiers such as MRN and invoice numbers are unique within a hospital.

-- CreateEnum
CREATE TYPE "HospitalStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'SUPER_ADMIN';

-- DropIndex
DROP INDEX "Bed_label_key";

-- DropIndex
DROP INDEX "Department_code_key";

-- DropIndex
DROP INDEX "Drug_name_strength_form_key";

-- DropIndex
DROP INDEX "Invoice_number_key";

-- DropIndex
DROP INDEX "LabTest_code_key";

-- DropIndex
DROP INDEX "Patient_mrn_key";

-- DropIndex
DROP INDEX "Payment_receiptNumber_key";

-- DropIndex
DROP INDEX "Ward_code_key";

-- AlterTable
ALTER TABLE "Admission" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Bed" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "BedAssignment" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "ClinicalNote" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Department" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Dispensation" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "DispenseLine" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Doctor" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "DoctorSchedule" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Drug" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "DrugBatch" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Encounter" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
CREATE SEQUENCE facilitysettings_id_seq;
ALTER TABLE "FacilitySettings" ADD COLUMN "hospitalId" TEXT,
ALTER COLUMN "id" SET DEFAULT nextval('facilitysettings_id_seq');
ALTER SEQUENCE facilitysettings_id_seq OWNED BY "FacilitySettings"."id";

-- AlterTable
ALTER TABLE "HandoffTask" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "InvoiceLine" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "LabOrder" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "LabTest" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "NoteAmendment" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Patient" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Prescription" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "PrescriptionItem" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Vitals" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "Ward" ADD COLUMN "hospitalId" TEXT;

-- AlterTable
ALTER TABLE "WardRoom" ADD COLUMN "hospitalId" TEXT;

-- CreateTable
CREATE TABLE "Hospital" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "HospitalStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Hospital_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Hospital_slug_key" ON "Hospital"("slug");

-- CreateIndex
CREATE INDEX "Admission_hospitalId_idx" ON "Admission"("hospitalId");

-- CreateIndex
CREATE INDEX "Appointment_hospitalId_idx" ON "Appointment"("hospitalId");

-- CreateIndex
CREATE INDEX "AuditLog_hospitalId_idx" ON "AuditLog"("hospitalId");

-- CreateIndex
CREATE INDEX "Bed_hospitalId_idx" ON "Bed"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "Bed_hospitalId_label_key" ON "Bed"("hospitalId", "label");

-- CreateIndex
CREATE INDEX "BedAssignment_hospitalId_idx" ON "BedAssignment"("hospitalId");

-- CreateIndex
CREATE INDEX "ClinicalNote_hospitalId_idx" ON "ClinicalNote"("hospitalId");

-- CreateIndex
CREATE INDEX "Department_hospitalId_idx" ON "Department"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "Department_hospitalId_code_key" ON "Department"("hospitalId", "code");

-- CreateIndex
CREATE INDEX "Dispensation_hospitalId_idx" ON "Dispensation"("hospitalId");

-- CreateIndex
CREATE INDEX "DispenseLine_hospitalId_idx" ON "DispenseLine"("hospitalId");

-- CreateIndex
CREATE INDEX "Doctor_hospitalId_idx" ON "Doctor"("hospitalId");

-- CreateIndex
CREATE INDEX "DoctorSchedule_hospitalId_idx" ON "DoctorSchedule"("hospitalId");

-- CreateIndex
CREATE INDEX "Drug_hospitalId_idx" ON "Drug"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "Drug_hospitalId_name_strength_form_key" ON "Drug"("hospitalId", "name", "strength", "form");

-- CreateIndex
CREATE INDEX "DrugBatch_hospitalId_idx" ON "DrugBatch"("hospitalId");

-- CreateIndex
CREATE INDEX "Encounter_hospitalId_idx" ON "Encounter"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "FacilitySettings_hospitalId_key" ON "FacilitySettings"("hospitalId");

-- CreateIndex
CREATE INDEX "HandoffTask_hospitalId_idx" ON "HandoffTask"("hospitalId");

-- CreateIndex
CREATE INDEX "Invoice_hospitalId_idx" ON "Invoice"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_hospitalId_number_key" ON "Invoice"("hospitalId", "number");

-- CreateIndex
CREATE INDEX "InvoiceLine_hospitalId_idx" ON "InvoiceLine"("hospitalId");

-- CreateIndex
CREATE INDEX "LabOrder_hospitalId_idx" ON "LabOrder"("hospitalId");

-- CreateIndex
CREATE INDEX "LabTest_hospitalId_idx" ON "LabTest"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "LabTest_hospitalId_code_key" ON "LabTest"("hospitalId", "code");

-- CreateIndex
CREATE INDEX "NoteAmendment_hospitalId_idx" ON "NoteAmendment"("hospitalId");

-- CreateIndex
CREATE INDEX "Patient_hospitalId_idx" ON "Patient"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_hospitalId_mrn_key" ON "Patient"("hospitalId", "mrn");

-- CreateIndex
CREATE INDEX "Payment_hospitalId_idx" ON "Payment"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_hospitalId_receiptNumber_key" ON "Payment"("hospitalId", "receiptNumber");

-- CreateIndex
CREATE INDEX "Prescription_hospitalId_idx" ON "Prescription"("hospitalId");

-- CreateIndex
CREATE INDEX "PrescriptionItem_hospitalId_idx" ON "PrescriptionItem"("hospitalId");

-- CreateIndex
CREATE INDEX "User_hospitalId_idx" ON "User"("hospitalId");

-- CreateIndex
CREATE INDEX "Vitals_hospitalId_idx" ON "Vitals"("hospitalId");

-- CreateIndex
CREATE INDEX "Ward_hospitalId_idx" ON "Ward"("hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "Ward_hospitalId_code_key" ON "Ward"("hospitalId", "code");

-- CreateIndex
CREATE INDEX "WardRoom_hospitalId_idx" ON "WardRoom"("hospitalId");

-- Backfill: the existing single hospital becomes tenant #1.
INSERT INTO "Hospital" ("id", "slug", "name", "status", "createdAt")
SELECT 'hosp_default', COALESCE(NULLIF(trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), ''), 'hospital-1'), name, 'ACTIVE', now()
FROM "FacilitySettings" ORDER BY "id" LIMIT 1;

UPDATE "Admission" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Appointment" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Bed" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "BedAssignment" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "ClinicalNote" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Department" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Dispensation" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "DispenseLine" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Doctor" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "DoctorSchedule" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Drug" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "DrugBatch" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Encounter" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "FacilitySettings" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "HandoffTask" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Invoice" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "InvoiceLine" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "LabOrder" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "LabTest" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "NoteAmendment" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Patient" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Payment" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Prescription" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "PrescriptionItem" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Vitals" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "Ward" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "WardRoom" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "User" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');
UPDATE "AuditLog" SET "hospitalId" = 'hosp_default' WHERE "hospitalId" IS NULL AND EXISTS (SELECT 1 FROM "Hospital" WHERE id = 'hosp_default');

ALTER TABLE "Admission" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Appointment" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Bed" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "BedAssignment" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "ClinicalNote" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Department" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Dispensation" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "DispenseLine" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Doctor" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "DoctorSchedule" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Drug" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "DrugBatch" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Encounter" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "FacilitySettings" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "HandoffTask" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Invoice" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "InvoiceLine" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "LabOrder" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "LabTest" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "NoteAmendment" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Patient" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Payment" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Prescription" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "PrescriptionItem" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Vitals" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "Ward" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "WardRoom" ALTER COLUMN "hospitalId" SET NOT NULL;
SELECT setval('facilitysettings_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM "FacilitySettings"), 1));

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FacilitySettings" ADD CONSTRAINT "FacilitySettings_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Doctor" ADD CONSTRAINT "Doctor_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorSchedule" ADD CONSTRAINT "DoctorSchedule_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Encounter" ADD CONSTRAINT "Encounter_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vitals" ADD CONSTRAINT "Vitals_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicalNote" ADD CONSTRAINT "ClinicalNote_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NoteAmendment" ADD CONSTRAINT "NoteAmendment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Drug" ADD CONSTRAINT "Drug_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DrugBatch" ADD CONSTRAINT "DrugBatch_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Prescription" ADD CONSTRAINT "Prescription_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrescriptionItem" ADD CONSTRAINT "PrescriptionItem_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dispensation" ADD CONSTRAINT "Dispensation_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DispenseLine" ADD CONSTRAINT "DispenseLine_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabTest" ADD CONSTRAINT "LabTest_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ward" ADD CONSTRAINT "Ward_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WardRoom" ADD CONSTRAINT "WardRoom_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bed" ADD CONSTRAINT "Bed_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Admission" ADD CONSTRAINT "Admission_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BedAssignment" ADD CONSTRAINT "BedAssignment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoffTask" ADD CONSTRAINT "HandoffTask_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceLine" ADD CONSTRAINT "InvoiceLine_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Defence in depth: a row inserted without an explicit hospital takes the connection's app.hospital_id,
-- and fails if none is set, so nothing can be written as 'no hospital'.
ALTER TABLE "Admission" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Appointment" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Bed" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "BedAssignment" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "ClinicalNote" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Department" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Dispensation" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "DispenseLine" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Doctor" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "DoctorSchedule" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Drug" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "DrugBatch" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Encounter" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "FacilitySettings" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "HandoffTask" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Invoice" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "InvoiceLine" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "LabOrder" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "LabTest" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "NoteAmendment" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Patient" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Payment" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Prescription" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "PrescriptionItem" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Vitals" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "Ward" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
ALTER TABLE "WardRoom" ALTER COLUMN "hospitalId" SET DEFAULT current_setting('app.hospital_id');
