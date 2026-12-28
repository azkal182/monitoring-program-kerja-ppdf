import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { bulkApproveCabinetSchema } from "@/lib/validations/management";
import {
  assertPeriodNotRatified,
  assertStudentAvailableForPosition,
  handleManagementError,
  ManagementError,
  openOfficerTenure,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ cabinetId: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { cabinetId } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = bulkApproveCabinetSchema.safeParse({
      ...(body && typeof body === "object" ? body : {}),
      cabinetId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const decisionReason =
      parsed.data.decisionReason ||
      "Disetujui secara kolektif (kandidat tunggal)";
    const selectedIds = parsed.data.candidateIds;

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
          ...(selectedIds && selectedIds.length > 0
            ? { id: { in: selectedIds } }
            : {}),
        },
        orderBy: { createdAt: "asc" },
      });

      if (pendingCandidates.length === 0) {
        return {
          approvedCount: 0,
          skippedConflictCount: 0,
          skippedInvalidCount: 0,
          approvedIds: [],
        };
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
      let skippedInvalidCount = 0;

      for (const candidate of pendingCandidates) {
        if (candidate.boyong || candidate.sidafaStatus !== "aktif") {
          skippedInvalidCount++;
          continue;
        }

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
        skippedInvalidCount,
        approvedIds,
      };
    });

    emitManagementEvent({
      type: "cabinet_bulk_approved",
      cabinetId,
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
