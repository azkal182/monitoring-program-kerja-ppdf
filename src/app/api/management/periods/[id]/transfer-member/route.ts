import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { transferMemberSchema } from "@/lib/validations/management";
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

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id: periodId } = await params;
    const body = await request.json();
    const parsed = transferMemberSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { candidateId, targetCabinetId, reason, approveInTarget } =
      parsed.data;
    const cleanReason = reason?.trim() || "";

    const result = await prisma.$transaction(async (tx) => {
      const period = await tx.managementPeriod.findUnique({
        where: { id: periodId },
      });
      if (!period) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }
      if (!period.isActive) {
        throw new ManagementError(
          "Pemindahan anggota hanya dapat dilakukan pada periode yang sedang aktif",
          400
        );
      }

      const sourceCandidate = await tx.consolidationCandidate.findFirst({
        where: { id: candidateId, periodId },
        include: {
          cabinet: { select: { id: true, name: true } },
        },
      });

      if (!sourceCandidate) {
        throw new ManagementError(
          "Data anggota/kandidat asal tidak ditemukan",
          404
        );
      }

      if (
        sourceCandidate.status !== CandidateStatus.APPROVED &&
        sourceCandidate.status !== CandidateStatus.PENDING
      ) {
        throw new ManagementError(
          "Hanya anggota aktif (Disetujui) atau kandidat Menunggu yang dapat dipindahkan",
          400
        );
      }

      if (sourceCandidate.status === CandidateStatus.PENDING) {
        assertPeriodNotRatified(period);
      }

      if (sourceCandidate.cabinetId === targetCabinetId) {
        throw new ManagementError(
          "Kabinet tujuan harus berbeda dari kabinet asal",
          400
        );
      }

      const targetCabinet = await tx.periodCabinet.findFirst({
        where: { id: targetCabinetId, periodId },
        select: { id: true, name: true, hasMembers: true },
      });

      if (!targetCabinet) {
        throw new ManagementError(
          "Kabinet tujuan tidak ditemukan pada periode ini",
          404
        );
      }
      if (!targetCabinet.hasMembers) {
        throw new ManagementError(
          `Kabinet ${targetCabinet.name} tidak memiliki anggota`,
          400
        );
      }

      const existingTarget = await tx.consolidationCandidate.findUnique({
        where: {
          periodId_cabinetId_idSantri: {
            periodId,
            cabinetId: targetCabinet.id,
            idSantri: sourceCandidate.idSantri,
          },
        },
      });

      const now = new Date();
      const suffix = cleanReason ? ` (${cleanReason})` : "";
      const noteSuffix = cleanReason ? ` — ${cleanReason}` : "";

      // =====================================================================
      // CASE 1: PINDAH ANGGOTA AKTIF (APPROVED -> APPROVED di kabinet tujuan)
      // =====================================================================
      if (sourceCandidate.status === CandidateStatus.APPROVED) {
        await assertStudentAvailableForPosition(
          tx,
          periodId,
          sourceCandidate.idSantri,
          { ignoreApprovedMember: true }
        );

        await closeOfficerTenure(tx, {
          periodId,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: sourceCandidate.cabinetId,
          idSantri: sourceCandidate.idSantri,
          exitReason: `Pindah ke ${targetCabinet.name}${noteSuffix}`,
          endedById: authResult.user.id,
        });

        await tx.consolidationCandidate.update({
          where: { id: sourceCandidate.id },
          data: {
            status: CandidateStatus.REJECTED,
            decisionReason: `Dipindahkan ke ${targetCabinet.name}${suffix}`,
            decidedAt: now,
            decidedById: authResult.user.id,
          },
        });

        const targetDecisionReason = `Dipindahkan dari ${sourceCandidate.cabinet.name}${suffix}`;
        const targetCandidate = existingTarget
          ? await tx.consolidationCandidate.update({
              where: { id: existingTarget.id },
              data: {
                nis: sourceCandidate.nis,
                nama: sourceCandidate.nama,
                alamat: sourceCandidate.alamat,
                sidafaStatus: sourceCandidate.sidafaStatus,
                boyong: sourceCandidate.boyong,
                status: CandidateStatus.APPROVED,
                decisionReason: targetDecisionReason,
                decidedAt: now,
                decidedById: authResult.user.id,
              },
            })
          : await tx.consolidationCandidate.create({
              data: {
                periodId,
                cabinetId: targetCabinet.id,
                idSantri: sourceCandidate.idSantri,
                nis: sourceCandidate.nis,
                nama: sourceCandidate.nama,
                alamat: sourceCandidate.alamat,
                sidafaStatus: sourceCandidate.sidafaStatus,
                boyong: sourceCandidate.boyong,
                proposalNote: sourceCandidate.proposalNote,
                submittedById: authResult.user.id,
                status: CandidateStatus.APPROVED,
                decisionReason: targetDecisionReason,
                decidedAt: now,
                decidedById: authResult.user.id,
              },
            });

        // Tolak usulan PENDING lain (jika ada) & perbarui alasan auto-reject lama
        await tx.consolidationCandidate.updateMany({
          where: {
            periodId,
            idSantri: sourceCandidate.idSantri,
            id: { notIn: [targetCandidate.id, sourceCandidate.id] },
            status: CandidateStatus.PENDING,
          },
          data: {
            status: CandidateStatus.REJECTED,
            decisionReason: `Sudah ditetapkan di ${targetCabinet.name}`,
            decidedAt: now,
            decidedById: authResult.user.id,
          },
        });

        await tx.consolidationCandidate.updateMany({
          where: {
            periodId,
            idSantri: sourceCandidate.idSantri,
            id: { notIn: [targetCandidate.id, sourceCandidate.id] },
            status: CandidateStatus.REJECTED,
            decisionReason: `Sudah ditetapkan di ${sourceCandidate.cabinet.name}`,
          },
          data: {
            decisionReason: `Sudah ditetapkan di ${targetCabinet.name}`,
          },
        });

        const entrySource = period.isRatified
          ? OfficerEntrySource.MASUK_TENGAH_PERIODE
          : OfficerEntrySource.KONSOLIDASI;

        await openOfficerTenure(tx, {
          periodId,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: targetCabinet.id,
          cabinetName: targetCabinet.name,
          student: {
            idSantri: sourceCandidate.idSantri,
            nis: sourceCandidate.nis,
            nama: sourceCandidate.nama,
            alamat: sourceCandidate.alamat,
          },
          entrySource,
          entryNote: `Pindah dari ${sourceCandidate.cabinet.name}${noteSuffix}`,
          createdById: authResult.user.id,
        });

        return {
          ok: true,
          mode: "APPROVED_TRANSFER" as const,
          studentName: sourceCandidate.nama,
          fromCabinetName: sourceCandidate.cabinet.name,
          toCabinetName: targetCabinet.name,
          targetCabinetId: targetCabinet.id,
        };
      }

      // =====================================================================
      // CASE 2: PINDAH KANDIDAT MENUNGGU (PENDING) DI RAPAT KONSOLIDASI
      // =====================================================================
      if (approveInTarget) {
        if (
          sourceCandidate.boyong ||
          sourceCandidate.sidafaStatus !== "aktif"
        ) {
          throw new ManagementError(
            `${sourceCandidate.nama} berstatus boyong atau nonaktif di SIDAFA dan tidak dapat disetujui.`,
            409
          );
        }

        // Pastikan tidak sedang menjabat di posisi manapun (termasuk anggota di kabinet lain)
        await assertStudentAvailableForPosition(
          tx,
          periodId,
          sourceCandidate.idSantri
        );

        await tx.consolidationCandidate.update({
          where: { id: sourceCandidate.id },
          data: {
            status: CandidateStatus.REJECTED,
            decisionReason: `Dipindahkan & disetujui di ${targetCabinet.name}${suffix}`,
            decidedAt: now,
            decidedById: authResult.user.id,
          },
        });

        const targetDecisionReason = `Dipindahkan dari ${sourceCandidate.cabinet.name}${suffix}`;
        const targetCandidate = existingTarget
          ? await tx.consolidationCandidate.update({
              where: { id: existingTarget.id },
              data: {
                nis: sourceCandidate.nis,
                nama: sourceCandidate.nama,
                alamat: sourceCandidate.alamat,
                sidafaStatus: sourceCandidate.sidafaStatus,
                boyong: sourceCandidate.boyong,
                status: CandidateStatus.APPROVED,
                decisionReason: targetDecisionReason,
                decidedAt: now,
                decidedById: authResult.user.id,
              },
            })
          : await tx.consolidationCandidate.create({
              data: {
                periodId,
                cabinetId: targetCabinet.id,
                idSantri: sourceCandidate.idSantri,
                nis: sourceCandidate.nis,
                nama: sourceCandidate.nama,
                alamat: sourceCandidate.alamat,
                sidafaStatus: sourceCandidate.sidafaStatus,
                boyong: sourceCandidate.boyong,
                proposalNote: sourceCandidate.proposalNote,
                submittedById: authResult.user.id,
                status: CandidateStatus.APPROVED,
                decisionReason: targetDecisionReason,
                decidedAt: now,
                decidedById: authResult.user.id,
              },
            });

        // Tolak semua usulan PENDING lain milik santri ini
        await tx.consolidationCandidate.updateMany({
          where: {
            periodId,
            idSantri: sourceCandidate.idSantri,
            id: { notIn: [targetCandidate.id, sourceCandidate.id] },
            status: CandidateStatus.PENDING,
          },
          data: {
            status: CandidateStatus.REJECTED,
            decisionReason: `Sudah ditetapkan di ${targetCabinet.name}`,
            decidedAt: now,
            decidedById: authResult.user.id,
          },
        });

        await openOfficerTenure(tx, {
          periodId,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: targetCabinet.id,
          cabinetName: targetCabinet.name,
          student: {
            idSantri: sourceCandidate.idSantri,
            nis: sourceCandidate.nis,
            nama: sourceCandidate.nama,
            alamat: sourceCandidate.alamat,
          },
          entrySource: OfficerEntrySource.KONSOLIDASI,
          entryNote: `Pindah dari ${sourceCandidate.cabinet.name}${noteSuffix}`,
          createdById: authResult.user.id,
        });

        return {
          ok: true,
          mode: "PENDING_TRANSFER_AND_APPROVE" as const,
          studentName: sourceCandidate.nama,
          fromCabinetName: sourceCandidate.cabinet.name,
          toCabinetName: targetCabinet.name,
          targetCabinetId: targetCabinet.id,
        };
      }

      // Pindah PENDING -> tetap PENDING di kabinet tujuan
      const mergedNote = cleanReason
        ? `Pindah usulan dari ${sourceCandidate.cabinet.name}: ${cleanReason}`
        : sourceCandidate.proposalNote ||
          `Pindah usulan dari ${sourceCandidate.cabinet.name}`;

      if (existingTarget) {
        if (existingTarget.status === CandidateStatus.APPROVED) {
          throw new ManagementError(
            `${sourceCandidate.nama} sudah disetujui sebagai anggota di ${targetCabinet.name}`,
            409
          );
        }

        if (existingTarget.status === CandidateStatus.REJECTED) {
          await tx.consolidationCandidate.update({
            where: { id: existingTarget.id },
            data: {
              status: CandidateStatus.PENDING,
              decisionReason: null,
              decidedAt: null,
              decidedById: null,
              proposalNote: existingTarget.proposalNote || mergedNote,
            },
          });
        }

        // Hapus baris asal agar tidak duplikat (karena sudah ada PENDING di tujuan)
        await tx.consolidationCandidate.delete({
          where: { id: sourceCandidate.id },
        });
      } else {
        await tx.consolidationCandidate.update({
          where: { id: sourceCandidate.id },
          data: {
            cabinetId: targetCabinet.id,
            proposalNote: mergedNote,
          },
        });
      }

      return {
        ok: true,
        mode: "PENDING_MOVE" as const,
        studentName: sourceCandidate.nama,
        fromCabinetName: sourceCandidate.cabinet.name,
        toCabinetName: targetCabinet.name,
        targetCabinetId: targetCabinet.id,
      };
    });

    emitManagementEvent({
      type:
        result.mode === "APPROVED_TRANSFER"
          ? "midterm_changed"
          : "candidate_decided",
      periodId,
      cabinetId: result.targetCabinetId,
    });

    return NextResponse.json(result);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memindahkan anggota ke kabinet tujuan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
