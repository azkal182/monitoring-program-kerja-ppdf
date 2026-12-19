-- AlterTable
ALTER TABLE "ManagementPeriod" ADD COLUMN     "isRatified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ratificationNote" TEXT,
ADD COLUMN     "ratifiedAt" TIMESTAMP(3),
ADD COLUMN     "ratifiedById" TEXT;

-- AddForeignKey
ALTER TABLE "ManagementPeriod" ADD CONSTRAINT "ManagementPeriod_ratifiedById_fkey" FOREIGN KEY ("ratifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
