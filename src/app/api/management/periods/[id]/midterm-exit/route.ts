import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { midtermExitSchema } from "@/lib/validations/management";
import {
  closeOfficerTenure,
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id: periodId } = await params;
    const body = await request.json();
    const parsed = midtermExitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { positionType, cabinetId, candidateId, exitReason } = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.managementPeriod.findUnique({
        where: { id: periodId },
      });
      if (!period) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }
      if (!period.isActive) {
        throw new ManagementError(
          "Mutasi hanya dapat dilakukan pada periode yang sedang aktif",
          400
        );
      }

      if (positionType === OfficerPositionType.KETUA_PONDOK) {
        if (!period.leaderIdSantri) {
          throw new ManagementError(
            "Ketua Pondok saat ini belum ditetapkan",
            400
          );
        }

        await closeOfficerTenure(tx, {
          periodId,
          positionType: OfficerPositionType.KETUA_PONDOK,
          idSantri: period.leaderIdSantri,
          exitReason,
          endedById: authResult.user.id,
        });

        await tx.managementPeriod.update({
          where: { id: periodId },
          data: {
            leaderIdSantri: null,
            leaderNis: null,
            leaderName: null,
            leaderAddress: null,
            leaderSidafaStatus: null,
            leaderBoyong: null,
          },
        });

        return { ok: true };
      }

      if (positionType === OfficerPositionType.KETUA_KABINET) {
        if (!cabinetId) {
          throw new ManagementError("Kabinet wajib dipilih", 400);
        }
        const cabinet = await tx.periodCabinet.findFirst({
          where: { id: cabinetId, periodId },
        });
        if (!cabinet || !cabinet.headIdSantri) {
          throw new ManagementError(
            "Ketua Kabinet saat ini belum ditetapkan",
            400
          );
        }

        await closeOfficerTenure(tx, {
          periodId,
          positionType: OfficerPositionType.KETUA_KABINET,
          cabinetId: cabinet.id,
          idSantri: cabinet.headIdSantri,
          exitReason,
          endedById: authResult.user.id,
        });

        await tx.periodCabinet.update({
          where: { id: cabinet.id },
          data: {
            headIdSantri: null,
            headNis: null,
            headName: null,
            headAddress: null,
            headSidafaStatus: null,
            headBoyong: null,
          },
        });

        return { ok: true };
      }

      // ANGGOTA
      if (!candidateId) {
        throw new ManagementError("ID anggota wajib disertakan", 400);
      }

      const member = await tx.consolidationCandidate.findFirst({
        where: {
          id: candidateId,
          periodId,
          status: CandidateStatus.APPROVED,
        },
        include: {
          cabinet: { select: { id: true, name: true } },
        },
      });

      if (!member) {
        throw new ManagementError("Anggota aktif tidak ditemukan", 404);
      }

      await closeOfficerTenure(tx, {
        periodId,
        positionType: OfficerPositionType.ANGGOTA,
        cabinetId: member.cabinet.id,
        idSantri: member.idSantri,
        exitReason,
        endedById: authResult.user.id,
      });

      await tx.consolidationCandidate.update({
        where: { id: member.id },
        data: {
          status: CandidateStatus.REJECTED,
          decisionReason: `Keluar dari kepengurusan: ${exitReason}`,
          decidedAt: new Date(),
          decidedById: authResult.user.id,
        },
      });

      return { ok: true };
    });

    emitManagementEvent({
      type: "midterm_changed",
      periodId,
      cabinetId,
    });

    return NextResponse.json(result);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mencatat pengurus keluar"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
