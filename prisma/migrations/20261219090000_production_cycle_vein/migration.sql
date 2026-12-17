-- Cycle Start / End Date & Time and the Vein details (ROBO, Distributor) of a
-- Daily Production record, all optional: existing records keep NULLs. When
-- both cycle times are set, End must not be before Start.
ALTER TABLE "production_records"
  ADD COLUMN "cycle_start_at" TIMESTAMP(3),
  ADD COLUMN "cycle_end_at" TIMESTAMP(3),
  ADD COLUMN "vein_robo" TEXT,
  ADD COLUMN "vein_distributor" TEXT;

ALTER TABLE "production_records" ADD CONSTRAINT "production_records_cycle_times_check" CHECK (
  "cycle_start_at" IS NULL OR "cycle_end_at" IS NULL OR "cycle_end_at" >= "cycle_start_at"
);
