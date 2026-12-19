import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  assertPeriodNotRatified,
  assertStudentAvailableForPosition,
  handleManagementError,
  ManagementError,
  openOfficerTenure,
  requireManagementRole,
} from "@/server/management";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ cabinetId: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { cabinetId } = await params;
    const body = await request.json().catch(() => ({}));
    const decisionReason =
      typeof body?.decisionReason === "string" && body.decisionReason.trim()
        ? body.decisionReason.trim()
        : "Disetujui secara kolektif (kandidat tunggal)";

    const result = await prisma.$transaction(async (tx) => {
      const cabinet = await tx.periodCabinet.findUnique({
        where: { id: cabinetId },
        include: { period: { select: { isRatified: true } } },
      });

      if (!cabinet) {
        throw new ManagementError("Kabinet tidak ditemukan", 404);
      }
      assertPeriodNotRatified(cabinet.period);

      if (!cabinet.hasMembers) {
        throw new ManagementError(
          "Kabinet ini tidak memiliki anggota",
          400
        );
      }

      const pendingCandidates = await tx.consolidationCandidate.findMany({
        where: {
          cabinetId,
          status: CandidateStatus.PENDING,
        },
        orderBy: { createdAt: "asc" },
      });

      if (pendingCandidates.length === 0) {
        return { approvedCount: 0, skippedConflictCount: 0, approvedIds: [] };
      }

      const studentIds = pendingCandidates.map((c) => c.idSantri);

      // Check proposals in OTHER cabinets for the same students
      const otherProposals = await tx.consolidationCandidate.findMany({
        where: {
          periodId: cabinet.periodId,
          cabinetId: { not: cabinetId },
          idSantri: { in: studentIds },
          status: { in: [CandidateStatus.PENDING, CandidateStatus.APPROVED] },
        },
        select: { idSantri: true },
      });

      const conflictStudentIds = new Set(otherProposals.map((p) => p.idSantri));
      const approvedIds: string[] = [];
      let skippedConflictCount = 0;

      for (const candidate of pendingCandidates) {
        if (conflictStudentIds.has(candidate.idSantri)) {
          skippedConflictCount++;
          continue;
        }

        try {
          await assertStudentAvailableForPosition(
            tx,
            cabinet.periodId,
            candidate.idSantri
          );
        } catch {
          skippedConflictCount++;
          continue;
        }

        await tx.consolidationCandidate.update({
          where: { id: candidate.id },
          data: {
            status: CandidateStatus.APPROVED,
            decisionReason,
            decidedAt: new Date(),
            decidedById: authResult.user.id,
          },
        });

        await openOfficerTenure(tx, {
          periodId: cabinet.periodId,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: cabinet.id,
          cabinetName: cabinet.name,
          student: {
            idSantri: candidate.idSantri,
            nis: candidate.nis,
            nama: candidate.nama,
            alamat: candidate.alamat,
          },
          entrySource: OfficerEntrySource.KONSOLIDASI,
          entryNote: decisionReason,
          createdById: authResult.user.id,
        });
        approvedIds.push(candidate.id);
      }

      return {
        approvedCount: approvedIds.length,
        skippedConflictCount,
        approvedIds,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menyetujui kandidat tunggal secara kolektif"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
