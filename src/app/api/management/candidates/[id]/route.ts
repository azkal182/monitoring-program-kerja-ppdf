import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  assertPeriodNotRatified,
  closeOfficerTenure,
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const isAdmin = authResult.user.role === Role.ADMIN;

    await prisma.$transaction(async (tx) => {
      const candidate = await tx.consolidationCandidate.findUnique({
        where: { id },
        include: {
          period: {
            select: {
              isActive: true,
              isSubmissionLocked: true,
              isRatified: true,
            },
          },
          cabinet: { select: { name: true, divisionId: true } },
        },
      });

      if (!candidate) {
        throw new ManagementError("Kandidat tidak ditemukan", 404);
      }
      assertPeriodNotRatified(candidate.period);

      if (!isAdmin) {
        if (candidate.cabinet.divisionId !== authResult.user.divisionId) {
          throw new ManagementError(
            "Anda tidak memiliki akses ke kandidat kabinet ini",
            403
          );
        }
        if (!candidate.period.isActive) {
          throw new ManagementError(
            "Hanya setoran pada periode aktif yang dapat diubah",
            403
          );
        }
        if (candidate.period.isSubmissionLocked) {
          throw new ManagementError(
            "Setoran kandidat sedang dikunci oleh Admin untuk Rapat Konsolidasi",
            403
          );
        }
        if (candidate.status !== CandidateStatus.PENDING) {
          throw new ManagementError(
            "Kandidat yang sudah diputuskan dalam rapat konsolidasi tidak dapat dihapus oleh koordinator",
            400
          );
        }
      }

      // If admin removes an APPROVED member, close active tenure and re-open any sibling proposals auto-rejected solely because of this cabinet
      if (candidate.status === CandidateStatus.APPROVED) {
        await closeOfficerTenure(tx, {
          periodId: candidate.periodId,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: candidate.cabinetId,
          idSantri: candidate.idSantri,
          exitReason: "Dikeluarkan dari kabinet",
          endedById: authResult.user.id,
        });

        await tx.consolidationCandidate.updateMany({
          where: {
            periodId: candidate.periodId,
            idSantri: candidate.idSantri,
            id: { not: candidate.id },
            status: CandidateStatus.REJECTED,
            decisionReason: `Sudah ditetapkan di ${candidate.cabinet.name}`,
          },
          data: {
            status: CandidateStatus.PENDING,
            decisionReason: null,
            decidedAt: null,
            decidedById: null,
          },
        });
      }

      await tx.consolidationCandidate.delete({
        where: { id },
      });
    });

    emitManagementEvent({ type: "candidate_deleted" });

    return NextResponse.json({ message: "Kandidat berhasil dihapus" });
  } catch (error) {
    const handled = handleManagementError(error, "Gagal menghapus kandidat");
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
