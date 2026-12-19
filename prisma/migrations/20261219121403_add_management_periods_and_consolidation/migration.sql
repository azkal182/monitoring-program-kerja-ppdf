-- CreateEnum
CREATE TYPE "CandidateStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Division" ADD COLUMN     "defaultHasMembers" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "ManagementPeriod" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isSubmissionLocked" BOOLEAN NOT NULL DEFAULT false,
    "leaderIdSantri" TEXT,
    "leaderNis" TEXT,
    "leaderName" TEXT,
    "leaderAddress" TEXT,
    "leaderSidafaStatus" TEXT,
    "leaderBoyong" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManagementPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PeriodCabinet" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "divisionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hasMembers" BOOLEAN NOT NULL DEFAULT true,
    "memberQuota" INTEGER,
    "order" INTEGER NOT NULL DEFAULT 0,
    "headIdSantri" TEXT,
    "headNis" TEXT,
    "headName" TEXT,
    "headAddress" TEXT,
    "headSidafaStatus" TEXT,
    "headBoyong" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodCabinet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsolidationCandidate" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "cabinetId" TEXT NOT NULL,
    "idSantri" TEXT NOT NULL,
    "nis" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "alamat" TEXT NOT NULL,
    "sidafaStatus" TEXT NOT NULL,
    "boyong" BOOLEAN NOT NULL DEFAULT false,
    "proposalNote" TEXT,
    "status" "CandidateStatus" NOT NULL DEFAULT 'PENDING',
    "decisionReason" TEXT,
    "decidedAt" TIMESTAMP(3),
    "submittedById" TEXT,
    "decidedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsolidationCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ManagementPeriod_name_key" ON "ManagementPeriod"("name");

-- CreateIndex
CREATE INDEX "ManagementPeriod_isActive_idx" ON "ManagementPeriod"("isActive");

-- CreateIndex
CREATE INDEX "PeriodCabinet_periodId_idx" ON "PeriodCabinet"("periodId");

-- CreateIndex
CREATE INDEX "PeriodCabinet_divisionId_idx" ON "PeriodCabinet"("divisionId");

-- CreateIndex
CREATE UNIQUE INDEX "PeriodCabinet_periodId_divisionId_key" ON "PeriodCabinet"("periodId", "divisionId");

-- CreateIndex
CREATE INDEX "ConsolidationCandidate_periodId_idSantri_idx" ON "ConsolidationCandidate"("periodId", "idSantri");

-- CreateIndex
CREATE INDEX "ConsolidationCandidate_cabinetId_status_idx" ON "ConsolidationCandidate"("cabinetId", "status");

-- CreateIndex
CREATE INDEX "ConsolidationCandidate_periodId_status_idx" ON "ConsolidationCandidate"("periodId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ConsolidationCandidate_periodId_cabinetId_idSantri_key" ON "ConsolidationCandidate"("periodId", "cabinetId", "idSantri");

-- CreateIndex
CREATE INDEX "Division_isActive_idx" ON "Division"("isActive");

-- AddForeignKey
ALTER TABLE "PeriodCabinet" ADD CONSTRAINT "PeriodCabinet_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ManagementPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodCabinet" ADD CONSTRAINT "PeriodCabinet_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "Division"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsolidationCandidate" ADD CONSTRAINT "ConsolidationCandidate_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ManagementPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsolidationCandidate" ADD CONSTRAINT "ConsolidationCandidate_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "PeriodCabinet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsolidationCandidate" ADD CONSTRAINT "ConsolidationCandidate_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsolidationCandidate" ADD CONSTRAINT "ConsolidationCandidate_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Enforce single active period at DB level
CREATE UNIQUE INDEX "ManagementPeriod_single_active_idx" ON "ManagementPeriod"("isActive") WHERE "isActive" = true;

-- Enforce no duplicate placement: a student can only be APPROVED in one cabinet per period
CREATE UNIQUE INDEX "ConsolidationCandidate_single_approved_idx" ON "ConsolidationCandidate"("periodId", "idSantri") WHERE "status" = 'APPROVED';
