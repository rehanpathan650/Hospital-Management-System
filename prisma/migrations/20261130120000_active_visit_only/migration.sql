-- A completed visit must not block the same patient returning to the same doctor later that day.
DROP INDEX IF EXISTS appointment_patient_day_unique;
CREATE UNIQUE INDEX appointment_patient_day_unique
  ON "Appointment" ("patientId", "doctorId", "date")
  WHERE "status" IN ('BOOKED', 'CHECKED_IN', 'IN_CONSULTATION');
