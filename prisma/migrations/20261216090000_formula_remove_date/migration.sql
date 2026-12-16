-- Formula Creation no longer has a Date field. The dates entered on existing
-- formulas are removed with the column. Lists, "today" and report periods use
-- when a formula was saved (created_at) instead, so that is indexed.

-- DropIndex
DROP INDEX "formulas_date_idx";

-- AlterTable
ALTER TABLE "formulas" DROP COLUMN "date";

-- CreateIndex
CREATE INDEX "formulas_created_at_idx" ON "formulas"("created_at");
