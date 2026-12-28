import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { consolidationDecisionSchema } from "@/lib/validations/management";
import {
  assertPeriodNotRatified,
  assertStudentAvailableForPosition,
  closeOfficerTenure,
  handleManagementError,
  ManagementError,
  openOfficerTenure,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const parsed = consolidationDecisionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { status, decisionReason, reassignFromExisting } = parsed.data;

    const updated = await prisma.$transaction(async (tx) => {
      const candidate = await tx.consolidationCandidate.findUnique({
        where: { id },
        include: {
          period: { select: { isRatified: true } },
          cabinet: {
            select: {
              id: true,
              name: true,
              hasMembers: true,
            },
          },
        },
      });

      if (!candidate) {
        throw new ManagementError("Kandidat tidak ditemukan", 404);
      }
      assertPeriodNotRatified(candidate.period);

      if (status === CandidateStatus.APPROVED) {
        if (!candidate.cabinet.hasMembers) {
          throw new ManagementError(
            `Kabinet ${candidate.cabinet.name} tidak memiliki anggota`,
            400
          );
        }

        if (candidate.boyong || candidate.sidafaStatus !== "aktif") {
          throw new ManagementError(
            `${candidate.nama} berstatus boyong atau nonaktif di SIDAFA dan tidak dapat disetujui sebagai anggota.`,
            409
          );
        }

        // Cannot be Ketua Pondok or Ketua Kabinet
        await assertStudentAvailableForPosition(
          tx,
          candidate.periodId,
          candidate.idSantri,
          { ignoreApprovedMember: true }
        );

        const existingApproved = await tx.consolidationCandidate.findFirst({
          where: {
            periodId: candidate.periodId,
            idSantri: candidate.idSantri,
            status: CandidateStatus.APPROVED,
            id: { not: candidate.id },
          },
          include: {
            cabinet: { select: { id: true, name: true } },
          },
        });

        if (existingApproved) {
          if (!reassignFromExisting) {
            throw new ManagementError(
              `${candidate.nama} sudah ditetapkan di ${existingApproved.cabinet.name}. Gunakan opsi pindahkan penetapan untuk memindahkannya ke ${candidate.cabinet.name}.`,
              409,
              {
                conflictType: "APPROVED_MEMBER",
                existingCandidateId: existingApproved.id,
                existingCabinetId: existingApproved.cabinetId,
                existingCabinetName: existingApproved.cabinet.name,
              }
            );
          }

          await tx.consolidationCandidate.update({
            where: { id: existingApproved.id },
            data: {
              status: CandidateStatus.REJECTED,
              decisionReason: `Dipindahkan ke ${candidate.cabinet.name}`,
              decidedAt: new Date(),
              decidedById: authResult.user.id,
            },
          });

          await closeOfficerTenure(tx, {
            periodId: candidate.periodId,
            positionType: OfficerPositionType.ANGGOTA,
            cabinetId: existingApproved.cabinetId,
            idSantri: candidate.idSantri,
            exitReason: `Dipindahkan ke ${candidate.cabinet.name}`,
            endedById: authResult.user.id,
          });
        }

        const approvedCandidate = await tx.consolidationCandidate.update({
          where: { id: candidate.id },
          data: {
            status: CandidateStatus.APPROVED,
            decisionReason: decisionReason ?? null,
            decidedAt: new Date(),
            decidedById: authResult.user.id,
          },
          include: {
            cabinet: { select: { id: true, name: true, divisionId: true } },
          },
        });

        await openOfficerTenure(tx, {
          periodId: candidate.periodId,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: candidate.cabinet.id,
          cabinetName: candidate.cabinet.name,
          student: {
            idSantri: candidate.idSantri,
            nis: candidate.nis,
            nama: candidate.nama,
            alamat: candidate.alamat,
          },
          entrySource: OfficerEntrySource.KONSOLIDASI,
          entryNote: decisionReason ?? candidate.proposalNote,
          createdById: authResult.user.id,
        });

        // Auto-resolve other PENDING proposals for the same student
        await tx.consolidationCandidate.updateMany({
          where: {
            periodId: candidate.periodId,
            idSantri: candidate.idSantri,
            id: { not: candidate.id },
            status: CandidateStatus.PENDING,
          },
          data: {
            status: CandidateStatus.REJECTED,
            decisionReason: `Sudah ditetapkan di ${candidate.cabinet.name}`,
            decidedAt: new Date(),
            decidedById: authResult.user.id,
          },
        });

        return approvedCandidate;
      }

      // Transitioning to REJECTED or PENDING
      if (candidate.status === CandidateStatus.APPROVED) {
        await closeOfficerTenure(tx, {
          periodId: candidate.periodId,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: candidate.cabinetId,
          idSantri: candidate.idSantri,
          exitReason: "Keputusan rapat diubah",
          endedById: authResult.user.id,
          deleteDraft: true,
        });

        // Restore sibling proposals that were auto-rejected solely because of this cabinet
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

      return tx.consolidationCandidate.update({
        where: { id: candidate.id },
        data: {
          status,
          decisionReason:
            status === CandidateStatus.PENDING
              ? null
              : (decisionReason ?? null),
          decidedAt: status === CandidateStatus.PENDING ? null : new Date(),
          decidedById:
            status === CandidateStatus.PENDING ? null : authResult.user.id,
        },
        include: {
          cabinet: { select: { id: true, name: true, divisionId: true } },
        },
      });
    });

    emitManagementEvent({
      type: "candidate_decided",
      periodId: updated.periodId,
      cabinetId: updated.cabinetId,
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menyimpan keputusan konsolidasi"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
