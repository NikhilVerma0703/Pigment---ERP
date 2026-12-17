-- Slab Number Details on Daily Production records. Existing records keep
-- NULLs (they were saved before these fields existed); a record with slab
-- details has all four, with Stop >= Start, no negative numbers and the total
-- worked out as Stop - Start + 1 + Not Printed.
ALTER TABLE "production_records"
  ADD COLUMN "start_slab_no" INTEGER,
  ADD COLUMN "stop_slab_no" INTEGER,
  ADD COLUMN "slabs_not_printed" INTEGER,
  ADD COLUMN "total_slabs" INTEGER;

ALTER TABLE "production_records" ADD CONSTRAINT "production_records_slabs_check" CHECK (
  ("start_slab_no" IS NULL AND "stop_slab_no" IS NULL AND "slabs_not_printed" IS NULL AND "total_slabs" IS NULL)
  OR (
    "start_slab_no" IS NOT NULL AND "stop_slab_no" IS NOT NULL AND "slabs_not_printed" IS NOT NULL AND "total_slabs" IS NOT NULL
    AND "start_slab_no" >= 0
    AND "stop_slab_no" >= "start_slab_no"
    AND "slabs_not_printed" >= 0
    AND "total_slabs" = "stop_slab_no" - "start_slab_no" + 1 + "slabs_not_printed"
  )
);
