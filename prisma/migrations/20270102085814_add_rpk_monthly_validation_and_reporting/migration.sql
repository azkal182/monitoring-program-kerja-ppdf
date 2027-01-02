-- CreateEnum
CREATE TYPE "RpkApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REVISION_NEEDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReportingMethod" AS ENUM ('CHECKLIST', 'METRIC', 'PROGRESS', 'DOCUMENTATION');

-- CreateEnum
CREATE TYPE "TimingMode" AS ENUM ('SINGLE_CHECKIN', 'START_FINISH_AUTO', 'DEADLINE_TIME', 'DEADLINE_DATE', 'FLEXIBLE');

-- CreateEnum
CREATE TYPE "TimelinessStatus" AS ENUM ('ON_TIME', 'ON_TIME_GRACE', 'LATE', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('UNVERIFIED', 'VERIFIED', 'INVALID');

-- CreateEnum
CREATE TYPE "MonthlyValidationCycleStatus" AS ENUM ('OPEN', 'CLOSED', 'REOPENED_MIDMONTH');

-- CreateEnum
CREATE TYPE "MonthlyOverrideStatus" AS ENUM ('CONTINUE', 'ADJUSTED', 'PAUSED', 'ADDED_INCIDENTAL', 'AUTO_CONTINUED');

-- AlterEnum
ALTER TYPE "ScheduleType" ADD VALUE 'INCIDENTAL';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "SessionStatus" ADD VALUE 'PARTIAL';
ALTER TYPE "SessionStatus" ADD VALUE 'INCOMPLETE';

-- AlterTable
ALTER TABLE "ManagementPeriod" ADD COLUMN     "isRpkRatified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isRpkSubmissionLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rpkRatificationNote" TEXT,
ADD COLUMN     "rpkRatifiedAt" TIMESTAMP(3),
ADD COLUMN     "rpkRatifiedById" TEXT;

-- AlterTable
ALTER TABLE "Program" ADD COLUMN     "checklistItems" JSONB,
ADD COLUMN     "graceMinutes" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "mechanism" TEXT,
ADD COLUMN     "reportingMethod" "ReportingMethod" NOT NULL DEFAULT 'DOCUMENTATION',
ADD COLUMN     "requireLiveCamera" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rpkDecidedAt" TIMESTAMP(3),
ADD COLUMN     "rpkDecidedById" TEXT,
ADD COLUMN     "rpkReviewNote" TEXT,
ADD COLUMN     "rpkStatus" "RpkApprovalStatus" NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "rpkSubmittedById" TEXT,
ADD COLUMN     "sessionDurationMinutes" INTEGER,
ADD COLUMN     "targetMetricUnit" TEXT,
ADD COLUMN     "targetMetricValue" DOUBLE PRECISION,
ADD COLUMN     "targetOutcome" TEXT,
ADD COLUMN     "timingMode" "TimingMode" NOT NULL DEFAULT 'DEADLINE_TIME';

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "autoClosedAt" TIMESTAMP(3),
ADD COLUMN     "checklistPayload" JSONB,
ADD COLUMN     "followUpNote" TEXT,
ADD COLUMN     "isAutoClosed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lateDays" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lateMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "metricValue" DOUBLE PRECISION,
ADD COLUMN     "progressPercent" INTEGER,
ADD COLUMN     "summaryNote" TEXT,
ADD COLUMN     "timelinessStatus" "TimelinessStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
ADD COLUMN     "verificationNote" TEXT,
ADD COLUMN     "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" TEXT;

-- CreateTable
CREATE TABLE "MonthlyValidationCycle" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "status" "MonthlyValidationCycleStatus" NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "reopenedAt" TIMESTAMP(3),
    "reopenedReason" TEXT,
    "evaluationLockedAt" TIMESTAMP(3),
    "evaluationLockedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyValidationCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyProgramOverride" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "status" "MonthlyOverrideStatus" NOT NULL DEFAULT 'CONTINUE',
    "overrideScheduleTime" TEXT,
    "overrideDays" INTEGER[],
    "overrideMonthDays" INTEGER[],
    "overrideCustomDates" TIMESTAMP(3)[],
    "overrideTargetMetric" DOUBLE PRECISION,
    "note" TEXT,
    "effectiveFrom" DATE,
    "submittedById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyProgramOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MonthlyValidationCycle_periodId_status_idx" ON "MonthlyValidationCycle"("periodId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyValidationCycle_periodId_year_month_key" ON "MonthlyValidationCycle"("periodId", "year", "month");

-- CreateIndex
CREATE INDEX "MonthlyProgramOverride_cycleId_status_idx" ON "MonthlyProgramOverride"("cycleId", "status");

-- CreateIndex
CREATE INDEX "MonthlyProgramOverride_programId_idx" ON "MonthlyProgramOverride"("programId");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyProgramOverride_cycleId_programId_key" ON "MonthlyProgramOverride"("cycleId", "programId");

-- CreateIndex
CREATE INDEX "Program_rpkStatus_idx" ON "Program"("rpkStatus");

-- CreateIndex
CREATE INDEX "Session_timelinessStatus_idx" ON "Session"("timelinessStatus");

-- CreateIndex
CREATE INDEX "Session_verificationStatus_idx" ON "Session"("verificationStatus");

-- AddForeignKey
ALTER TABLE "Program" ADD CONSTRAINT "Program_rpkSubmittedById_fkey" FOREIGN KEY ("rpkSubmittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Program" ADD CONSTRAINT "Program_rpkDecidedById_fkey" FOREIGN KEY ("rpkDecidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManagementPeriod" ADD CONSTRAINT "ManagementPeriod_rpkRatifiedById_fkey" FOREIGN KEY ("rpkRatifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyValidationCycle" ADD CONSTRAINT "MonthlyValidationCycle_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ManagementPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyValidationCycle" ADD CONSTRAINT "MonthlyValidationCycle_evaluationLockedById_fkey" FOREIGN KEY ("evaluationLockedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyProgramOverride" ADD CONSTRAINT "MonthlyProgramOverride_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "MonthlyValidationCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyProgramOverride" ADD CONSTRAINT "MonthlyProgramOverride_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyProgramOverride" ADD CONSTRAINT "MonthlyProgramOverride_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyProgramOverride" ADD CONSTRAINT "MonthlyProgramOverride_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
