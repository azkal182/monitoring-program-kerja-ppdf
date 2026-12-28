import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  LegacyOfficerFollowUpStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { nominateLegacyOfficerSchema } from "@/lib/validations/management";
import {
  assertPeriodNotRatified,
  assertStudentAvailableForPosition,
  handleManagementError,
  ManagementError,
  openOfficerTenure,
  requireManagementRole,
} from "@/server/management";
import { findExternalStudentByNis, SidafaApiError } from "@/server/sidafa";
import { getKepengurusanTargetPeriod } from "@/server/period-context";
import { emitManagementEvent } from "@/server/management-events";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const isAdmin = authResult.user.role === Role.ADMIN;

    const { id } = await params;
    const body = await request.json();
    const parsed = nominateLegacyOfficerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const legacy = await prisma.legacyOfficer.findUnique({ where: { id } });
    if (!legacy) {
      throw new ManagementError("Data pengurus lama tidak ditemukan", 404);
    }

    let student;
    try {
      student = await findExternalStudentByNis(legacy.nis);
    } catch (error) {
      if (error instanceof SidafaApiError) {
        throw new ManagementError(error.message, error.statusCode);
      }
      throw error;
    }

    if (student.boyong) {
      throw new ManagementError(
        `Santri ${student.nama} (${student.nis}) sudah berstatus boyong di SIDAFA dan tidak dapat disetor sebagai kandidat.`,
        400
      );
    }
    if (student.status !== "aktif") {
      throw new ManagementError(
        `Santri ${student.nama} (${student.nis}) berstatus nonaktif di SIDAFA dan tidak dapat disetor sebagai kandidat.`,
        400
      );
    }

    const { cabinetId, proposalNote, directApprove } = parsed.data;
    const shouldApproveNow = isAdmin && directApprove;

    const created = await prisma.$transaction(async (tx) => {
      const targetPeriodInfo = await getKepengurusanTargetPeriod();
      const activePeriod = targetPeriodInfo
        ? await tx.managementPeriod.findUnique({
            where: { id: targetPeriodInfo.id },
          })
        : null;
      if (!activePeriod) {
        throw new ManagementError("Belum ada periode kepengurusan aktif", 404);
      }
      assertPeriodNotRatified(activePeriod);

      if (!isAdmin && activePeriod.isSubmissionLocked) {
        throw new ManagementError(
          "Setoran kandidat sedang dikunci oleh Admin untuk Rapat Konsolidasi",
          403
        );
      }

      let targetCabinet;
      if (isAdmin) {
        if (!cabinetId) {
          throw new ManagementError("Kabinet tujuan wajib dipilih", 400);
        }
        targetCabinet = await tx.periodCabinet.findFirst({
          where: { id: cabinetId, periodId: activePeriod.id },
        });
      } else {
        if (!authResult.user.divisionId) {
          throw new ManagementError(
            "Akun koordinator belum terhubung ke departemen/kabinet",
            403
          );
        }
        targetCabinet = await tx.periodCabinet.findFirst({
          where: {
            periodId: activePeriod.id,
            divisionId: authResult.user.divisionId,
          },
        });
      }
      if (!targetCabinet) {
        throw new ManagementError(
          "Kabinet tidak ditemukan pada periode aktif",
          404
        );
      }
      if (!targetCabinet.hasMembers) {
        throw new ManagementError(
          `Kabinet ${targetCabinet.name} tidak memiliki anggota pada periode ini`,
          400
        );
      }

      await assertStudentAvailableForPosition(
        tx,
        activePeriod.id,
        student.idSantri
      );

      const existingInSameCabinet = await tx.consolidationCandidate.findUnique({
        where: {
          periodId_cabinetId_idSantri: {
            periodId: activePeriod.id,
            cabinetId: targetCabinet.id,
            idSantri: student.idSantri,
          },
        },
      });

      if (
        existingInSameCabinet &&
        !(shouldApproveNow && existingInSameCabinet.status === CandidateStatus.REJECTED)
      ) {
        throw new ManagementError(
          `${student.nama} sudah ada di daftar kandidat ${targetCabinet.name}`,
          409
        );
      }

      const defaultNote =
        proposalNote ||
        (legacy.oldUnit
          ? `Pengurus lama (${legacy.oldUnit})`
          : "Pengurus lama");

      const candidate = existingInSameCabinet
        ? await tx.consolidationCandidate.update({
            where: { id: existingInSameCabinet.id },
            data: {
              nis: student.nis,
              nama: student.nama,
              alamat: student.alamat,
              sidafaStatus: student.status,
              boyong: student.boyong,
              proposalNote: defaultNote,
              status: CandidateStatus.APPROVED,
              decidedAt: new Date(),
              decidedById: authResult.user.id,
              decisionReason: defaultNote,
            },
            include: {
              cabinet: { select: { id: true, name: true, divisionId: true } },
            },
          })
        : await tx.consolidationCandidate.create({
            data: {
              periodId: activePeriod.id,
              cabinetId: targetCabinet.id,
              idSantri: student.idSantri,
              nis: student.nis,
              nama: student.nama,
              alamat: student.alamat,
              sidafaStatus: student.status,
              boyong: student.boyong,
              proposalNote: defaultNote,
              submittedById: authResult.user.id,
              status: shouldApproveNow
                ? CandidateStatus.APPROVED
                : CandidateStatus.PENDING,
              ...(shouldApproveNow && {
                decidedAt: new Date(),
                decidedById: authResult.user.id,
                decisionReason: defaultNote,
              }),
            },
            include: {
              cabinet: { select: { id: true, name: true, divisionId: true } },
            },
          });

      if (shouldApproveNow) {
        await tx.consolidationCandidate.updateMany({
          where: {
            periodId: activePeriod.id,
            idSantri: student.idSantri,
            id: { not: candidate.id },
            status: CandidateStatus.PENDING,
          },
          data: {
            status: CandidateStatus.REJECTED,
            decisionReason: `Sudah ditetapkan di ${targetCabinet.name}`,
            decidedAt: new Date(),
            decidedById: authResult.user.id,
          },
        });

        await openOfficerTenure(tx, {
          periodId: activePeriod.id,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: targetCabinet.id,
          cabinetName: targetCabinet.name,
          student,
          entrySource: OfficerEntrySource.PENETAPAN_LANGSUNG,
          entryNote: defaultNote,
          createdById: authResult.user.id,
        });
      }

      if (legacy.followUpStatus === LegacyOfficerFollowUpStatus.BELUM_DITENTUKAN) {
        await tx.legacyOfficer.update({
          where: { id: legacy.id },
          data: { followUpStatus: LegacyOfficerFollowUpStatus.LANJUT },
        });
      }

      return candidate;
    });

    emitManagementEvent({
      type: "candidate_created",
      periodId: created.periodId,
      cabinetId: created.cabinetId,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menyetorkan pengurus lama ke kandidat"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
