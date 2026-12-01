-- Database-level safeguards. These hold even under concurrent requests.

-- OPD: one active booking per doctor slot; tokens never reused for a doctor-day.
CREATE UNIQUE INDEX appointment_slot_unique
  ON "Appointment" ("doctorId", "date", "slotTime")
  WHERE "slotTime" IS NOT NULL AND "status" NOT IN ('CANCELLED', 'NO_SHOW');

CREATE UNIQUE INDEX appointment_token_unique
  ON "Appointment" ("doctorId", "date", "token");

-- A patient can't hold two active visits with the same doctor on the same day.
CREATE UNIQUE INDEX appointment_patient_day_unique
  ON "Appointment" ("patientId", "doctorId", "date")
  WHERE "status" NOT IN ('CANCELLED', 'NO_SHOW');

ALTER TABLE "Appointment" ADD CONSTRAINT appointment_token_positive CHECK ("token" > 0);

-- Pharmacy: stock can never go negative.
ALTER TABLE "DrugBatch" ADD CONSTRAINT drugbatch_quantity_nonnegative CHECK ("quantity" >= 0);
ALTER TABLE "DispenseLine" ADD CONSTRAINT dispenseline_quantity_positive CHECK ("quantity" > 0);
ALTER TABLE "PrescriptionItem" ADD CONSTRAINT rxitem_quantity_positive CHECK ("quantity" > 0);

-- Inpatient: a bed holds at most one active assignment; an admission holds at most one bed.
CREATE UNIQUE INDEX bedassignment_bed_active_unique
  ON "BedAssignment" ("bedId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX bedassignment_admission_active_unique
  ON "BedAssignment" ("admissionId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX admission_patient_active_unique
  ON "Admission" ("patientId") WHERE "status" = 'ADMITTED';

-- Billing
ALTER TABLE "Payment" ADD CONSTRAINT payment_amount_positive CHECK ("amount" > 0);
ALTER TABLE "InvoiceLine" ADD CONSTRAINT invoiceline_quantity_positive CHECK ("quantity" > 0);

-- Clinical notes: one note per encounter, and a signed note can only change
-- through an amendment (which increments version).
CREATE UNIQUE INDEX clinicalnote_encounter_unique ON "ClinicalNote" ("encounterId");

CREATE OR REPLACE FUNCTION clinicalnote_signed_guard() RETURNS trigger AS $$
BEGIN
  IF OLD."status" = 'SIGNED' THEN
    IF NEW."status" <> 'SIGNED' THEN
      RAISE EXCEPTION 'SIGNED_NOTE_IMMUTABLE' USING ERRCODE = 'P0001';
    END IF;
    IF NEW."version" = OLD."version" AND (
         NEW."complaint" IS DISTINCT FROM OLD."complaint" OR NEW."history" IS DISTINCT FROM OLD."history" OR
         NEW."examination" IS DISTINCT FROM OLD."examination" OR NEW."diagnosis" IS DISTINCT FROM OLD."diagnosis" OR
         NEW."plan" IS DISTINCT FROM OLD."plan") THEN
      RAISE EXCEPTION 'SIGNED_NOTE_IMMUTABLE' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER clinicalnote_signed_guard
  BEFORE UPDATE ON "ClinicalNote"
  FOR EACH ROW EXECUTE FUNCTION clinicalnote_signed_guard();

-- Lab: verified results are final.
CREATE OR REPLACE FUNCTION laborder_verified_guard() RETURNS trigger AS $$
BEGIN
  IF OLD."status" = 'VERIFIED' AND (
       NEW."status" <> 'VERIFIED' OR NEW."resultValue" IS DISTINCT FROM OLD."resultValue" OR
       NEW."flag" IS DISTINCT FROM OLD."flag" OR NEW."resultUnit" IS DISTINCT FROM OLD."resultUnit") THEN
    RAISE EXCEPTION 'VERIFIED_RESULT_IMMUTABLE' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER laborder_verified_guard
  BEFORE UPDATE ON "LabOrder"
  FOR EACH ROW EXECUTE FUNCTION laborder_verified_guard();
