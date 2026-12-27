-- CreateEnum
CREATE TYPE "LegacyOfficerFollowUpStatus" AS ENUM ('BELUM_DITENTUKAN', 'LANJUT', 'BOYONG', 'TIDAK_LANJUT');

-- CreateTable
CREATE TABLE "LegacyOfficer" (
    "id" TEXT NOT NULL,
    "nis" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "oldUnit" TEXT,
    "alamat" TEXT,
    "batchLabel" TEXT,
    "followUpStatus" "LegacyOfficerFollowUpStatus" NOT NULL DEFAULT 'BELUM_DITENTUKAN',
    "followUpNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LegacyOfficer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LegacyOfficer_nis_key" ON "LegacyOfficer"("nis");

-- CreateIndex
CREATE INDEX "LegacyOfficer_oldUnit_idx" ON "LegacyOfficer"("oldUnit");

-- CreateIndex
CREATE INDEX "LegacyOfficer_followUpStatus_idx" ON "LegacyOfficer"("followUpStatus");
