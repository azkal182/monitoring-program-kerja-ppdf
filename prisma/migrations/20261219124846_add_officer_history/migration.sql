-- CreateEnum
CREATE TYPE "OfficerPositionType" AS ENUM ('KETUA_PONDOK', 'KETUA_KABINET', 'ANGGOTA');

-- CreateEnum
CREATE TYPE "OfficerEntrySource" AS ENUM ('PENETAPAN_AWAL', 'KONSOLIDASI', 'PENETAPAN_LANGSUNG', 'MASUK_TENGAH_PERIODE');

-- CreateTable
CREATE TABLE "PeriodOfficerHistory" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "cabinetId" TEXT,
    "cabinetName" TEXT,
    "positionType" "OfficerPositionType" NOT NULL,
    "idSantri" TEXT NOT NULL,
    "nis" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "alamat" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "entrySource" "OfficerEntrySource" NOT NULL DEFAULT 'PENETAPAN_AWAL',
    "entryNote" TEXT,
    "exitReason" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "endedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodOfficerHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PeriodOfficerHistory_periodId_isActive_idx" ON "PeriodOfficerHistory"("periodId", "isActive");

-- CreateIndex
CREATE INDEX "PeriodOfficerHistory_periodId_idSantri_idx" ON "PeriodOfficerHistory"("periodId", "idSantri");

-- CreateIndex
CREATE INDEX "PeriodOfficerHistory_cabinetId_isActive_idx" ON "PeriodOfficerHistory"("cabinetId", "isActive");

-- AddForeignKey
ALTER TABLE "PeriodOfficerHistory" ADD CONSTRAINT "PeriodOfficerHistory_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "ManagementPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfficerHistory" ADD CONSTRAINT "PeriodOfficerHistory_cabinetId_fkey" FOREIGN KEY ("cabinetId") REFERENCES "PeriodCabinet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfficerHistory" ADD CONSTRAINT "PeriodOfficerHistory_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodOfficerHistory" ADD CONSTRAINT "PeriodOfficerHistory_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
