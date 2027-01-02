-- DropIndex
DROP INDEX "ScheduleInstance_programId_date_key";

-- AlterTable
ALTER TABLE "Program" ADD COLUMN     "reportingConfigured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "scheduleSlots" JSONB;

-- AlterTable
ALTER TABLE "ScheduleInstance" ADD COLUMN     "slotLabel" TEXT,
ADD COLUMN     "slotTime" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE UNIQUE INDEX "ScheduleInstance_programId_date_slotTime_key" ON "ScheduleInstance"("programId", "date", "slotTime");

