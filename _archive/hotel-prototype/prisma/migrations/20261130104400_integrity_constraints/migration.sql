-- Database-level integrity guarantees for room inventory.
-- Stays use half-open ranges [checkIn, checkOut): a guest departing on D
-- does not conflict with a guest arriving on D (same-day turnover).

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Reservation"
  ADD CONSTRAINT reservation_dates_valid CHECK ("checkOut" > "checkIn");

ALTER TABLE "Reservation"
  ADD CONSTRAINT reservation_rate_nonnegative CHECK ("rate" >= 0);

-- No two active stays may hold the same room on overlapping nights.
-- Enforced by PostgreSQL even under concurrent transactions.
ALTER TABLE "Reservation"
  ADD CONSTRAINT reservation_no_room_overlap
  EXCLUDE USING gist (
    "roomId" WITH =,
    daterange("checkIn", "checkOut", '[)') WITH &&
  )
  WHERE ("roomId" IS NOT NULL AND "status" IN ('TENTATIVE', 'CONFIRMED', 'CHECKED_IN'));

ALTER TABLE "MaintenanceBlock"
  ADD CONSTRAINT maintenance_dates_valid CHECK ("endDate" > "startDate");

-- Maintenance blocks may not overlap each other for the same room.
ALTER TABLE "MaintenanceBlock"
  ADD CONSTRAINT maintenance_no_overlap
  EXCLUDE USING gist (
    "roomId" WITH =,
    daterange("startDate", "endDate", '[)') WITH &&
  )
  WHERE ("active");

ALTER TABLE "Payment"
  ADD CONSTRAINT payment_amount_positive CHECK ("amount" > 0);

-- A room under maintenance cannot be given to a stay, and a block cannot be
-- placed over an existing stay. Row locks on the room serialise both paths.
CREATE OR REPLACE FUNCTION reservation_maintenance_guard() RETURNS trigger AS $$
BEGIN
  IF NEW."roomId" IS NOT NULL AND NEW."status" IN ('TENTATIVE', 'CONFIRMED', 'CHECKED_IN') THEN
    PERFORM 1 FROM "Room" WHERE "id" = NEW."roomId" FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM "MaintenanceBlock" m
      WHERE m."roomId" = NEW."roomId" AND m."active"
        AND daterange(m."startDate", m."endDate", '[)') && daterange(NEW."checkIn", NEW."checkOut", '[)')
    ) THEN
      RAISE EXCEPTION 'ROOM_UNDER_MAINTENANCE' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER reservation_maintenance_guard
  BEFORE INSERT OR UPDATE OF "roomId", "checkIn", "checkOut", "status" ON "Reservation"
  FOR EACH ROW EXECUTE FUNCTION reservation_maintenance_guard();

CREATE OR REPLACE FUNCTION maintenance_reservation_guard() RETURNS trigger AS $$
BEGIN
  IF NEW."active" THEN
    PERFORM 1 FROM "Room" WHERE "id" = NEW."roomId" FOR UPDATE;
    IF EXISTS (
      SELECT 1 FROM "Reservation" r
      WHERE r."roomId" = NEW."roomId"
        AND r."status" IN ('TENTATIVE', 'CONFIRMED', 'CHECKED_IN')
        AND daterange(r."checkIn", r."checkOut", '[)') && daterange(NEW."startDate", NEW."endDate", '[)')
    ) THEN
      RAISE EXCEPTION 'MAINTENANCE_OVERLAPS_STAY' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER maintenance_reservation_guard
  BEFORE INSERT OR UPDATE ON "MaintenanceBlock"
  FOR EACH ROW EXECUTE FUNCTION maintenance_reservation_guard();
