-- CreateEnum
CREATE TYPE "ManagementPeriodStatus" AS ENUM ('CONSOLIDATION', 'PLANNING', 'OPERATIONAL', 'ARCHIVED');

-- AlterTable: ManagementPeriod
ALTER TABLE "ManagementPeriod"
ADD COLUMN "status" "ManagementPeriodStatus" NOT NULL DEFAULT 'CONSOLIDATION',
ADD COLUMN "operationalStartedAt" TIMESTAMP(3);

-- Migrate existing ManagementPeriod rows cleanly:
-- Active + ratified -> PLANNING (ready for Raker / program input)
-- Active + not ratified -> CONSOLIDATION
-- Inactive -> ARCHIVED
UPDATE "ManagementPeriod"
SET "status" = CASE
    WHEN "isActive" = true AND "isRatified" = true THEN 'PLANNING'::"ManagementPeriodStatus"
    WHEN "isActive" = true AND "isRatified" = false THEN 'CONSOLIDATION'::"ManagementPeriodStatus"
    ELSE 'ARCHIVED'::"ManagementPeriodStatus"
END;

-- Drop old single-active index so CONSOLIDATION/PLANNING and OPERATIONAL can coexist during transition
DROP INDEX IF EXISTS "ManagementPeriod_single_active_idx";

-- Enforce at most ONE OPERATIONAL period and at most ONE preparing (CONSOLIDATION/PLANNING) period
CREATE UNIQUE INDEX "ManagementPeriod_single_operational_idx"
ON "ManagementPeriod"("status")
WHERE "status" = 'OPERATIONAL';

CREATE UNIQUE INDEX "ManagementPeriod_single_preparing_idx"
ON "ManagementPeriod"(("status" IN ('CONSOLIDATION', 'PLANNING')))
WHERE "status" IN ('CONSOLIDATION', 'PLANNING');

-- AlterTable: Program, Deadline, Quarter (nullable periodId so legacy pre-period data stays intact)
ALTER TABLE "Program" ADD COLUMN "periodId" TEXT;
ALTER TABLE "Deadline" ADD COLUMN "periodId" TEXT;
ALTER TABLE "Quarter" ADD COLUMN "periodId" TEXT;

-- CreateIndex
CREATE INDEX "ManagementPeriod_status_idx" ON "ManagementPeriod"("status");
CREATE INDEX "Program_periodId_idx" ON "Program"("periodId");
CREATE INDEX "Deadline_periodId_idx" ON "Deadline"("periodId");
CREATE INDEX "Quarter_periodId_idx" ON "Quarter"("periodId");

-- AddForeignKey
ALTER TABLE "Program" ADD CONSTRAINT "Program_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ManagementPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Deadline" ADD CONSTRAINT "Deadline_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ManagementPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Quarter" ADD CONSTRAINT "Quarter_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ManagementPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
