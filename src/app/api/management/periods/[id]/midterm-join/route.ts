import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { midtermJoinSchema } from "@/lib/validations/management";
import {
  assertStudentAvailableForPosition,
  closeOfficerTenure,
  handleManagementError,
  ManagementError,
  openOfficerTenure,
  rejectPendingProposalsForAppointedLeader,
  requireManagementRole,
  resolveSidafaStudent,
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
    const parsed = midtermJoinSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { positionType, cabinetId, idSantri, entryNote, replaceReason } =
      parsed.data;

    if (positionType !== OfficerPositionType.KETUA_PONDOK && !cabinetId) {
      return NextResponse.json(
        { error: "Kabinet wajib dipilih untuk posisi ini" },
        { status: 400 }
      );
    }

    const student = await resolveSidafaStudent(idSantri);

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

      const entrySource = period.isRatified
        ? OfficerEntrySource.MASUK_TENGAH_PERIODE
        : OfficerEntrySource.PENETAPAN_LANGSUNG;

      if (positionType === OfficerPositionType.KETUA_PONDOK) {
        await assertStudentAvailableForPosition(tx, periodId, student.idSantri, {
          ignoreLeader: true,
        });

        if (period.leaderIdSantri === student.idSantri) {
          throw new ManagementError(
            `${student.nama} sudah menjabat sebagai Ketua Pondok`,
            409
          );
        }

        if (period.leaderIdSantri) {
          await closeOfficerTenure(tx, {
            periodId,
            positionType: OfficerPositionType.KETUA_PONDOK,
            idSantri: period.leaderIdSantri,
            exitReason: replaceReason || "Diganti di tengah periode",
            endedById: authResult.user.id,
          });
        }

        await rejectPendingProposalsForAppointedLeader(
          tx,
          periodId,
          student.idSantri,
          "Ditetapkan sebagai Ketua Pondok",
          authResult.user.id
        );

        await tx.managementPeriod.update({
          where: { id: periodId },
          data: {
            leaderIdSantri: student.idSantri,
            leaderNis: student.nis,
            leaderName: student.nama,
            leaderAddress: student.alamat,
            leaderSidafaStatus: student.status,
            leaderBoyong: student.boyong,
          },
        });

        await openOfficerTenure(tx, {
          periodId,
          positionType: OfficerPositionType.KETUA_PONDOK,
          student,
          entrySource,
          entryNote: entryNote || "Penetapan Ketua Pondok",
          createdById: authResult.user.id,
        });

        return { ok: true, positionType };
      }

      const cabinet = await tx.periodCabinet.findFirst({
        where: { id: cabinetId!, periodId },
      });
      if (!cabinet) {
        throw new ManagementError("Kabinet tidak ditemukan pada periode ini", 404);
      }

      if (positionType === OfficerPositionType.KETUA_KABINET) {
        await assertStudentAvailableForPosition(tx, periodId, student.idSantri, {
          ignoreCabinetHeadId: cabinet.id,
        });

        if (cabinet.headIdSantri === student.idSantri) {
          throw new ManagementError(
            `${student.nama} sudah menjabat sebagai Ketua ${cabinet.name}`,
            409
          );
        }

        if (cabinet.headIdSantri) {
          await closeOfficerTenure(tx, {
            periodId,
            positionType: OfficerPositionType.KETUA_KABINET,
            cabinetId: cabinet.id,
            idSantri: cabinet.headIdSantri,
            exitReason: replaceReason || "Diganti di tengah periode",
            endedById: authResult.user.id,
          });
        }

        await rejectPendingProposalsForAppointedLeader(
          tx,
          periodId,
          student.idSantri,
          `Ditetapkan sebagai Ketua ${cabinet.name}`,
          authResult.user.id
        );

        await tx.periodCabinet.update({
          where: { id: cabinet.id },
          data: {
            headIdSantri: student.idSantri,
            headNis: student.nis,
            headName: student.nama,
            headAddress: student.alamat,
            headSidafaStatus: student.status,
            headBoyong: student.boyong,
          },
        });

        await openOfficerTenure(tx, {
          periodId,
          positionType: OfficerPositionType.KETUA_KABINET,
          cabinetId: cabinet.id,
          cabinetName: cabinet.name,
          student,
          entrySource,
          entryNote: entryNote || `Penetapan Ketua ${cabinet.name}`,
          createdById: authResult.user.id,
        });

        return { ok: true, positionType, cabinetId: cabinet.id };
      }

      // ANGGOTA
      if (!cabinet.hasMembers) {
        throw new ManagementError(
          `Kabinet ${cabinet.name} tidak memiliki anggota`,
          400
        );
      }

      await assertStudentAvailableForPosition(tx, periodId, student.idSantri);

      const existingCandidate = await tx.consolidationCandidate.findUnique({
        where: {
          periodId_cabinetId_idSantri: {
            periodId,
            cabinetId: cabinet.id,
            idSantri: student.idSantri,
          },
        },
      });

      const decisionReason =
        entryNote ||
        (period.isRatified
          ? "Masuk sebagai anggota di tengah periode"
          : "Ditetapkan langsung oleh Admin");

      const member = existingCandidate
        ? await tx.consolidationCandidate.update({
            where: { id: existingCandidate.id },
            data: {
              nis: student.nis,
              nama: student.nama,
              alamat: student.alamat,
              sidafaStatus: student.status,
              boyong: student.boyong,
              status: CandidateStatus.APPROVED,
              proposalNote: existingCandidate.proposalNote ?? (entryNote || null),
              decisionReason,
              decidedAt: new Date(),
              decidedById: authResult.user.id,
            },
          })
        : await tx.consolidationCandidate.create({
            data: {
              periodId,
              cabinetId: cabinet.id,
              idSantri: student.idSantri,
              nis: student.nis,
              nama: student.nama,
              alamat: student.alamat,
              sidafaStatus: student.status,
              boyong: student.boyong,
              proposalNote: entryNote || null,
              submittedById: authResult.user.id,
              status: CandidateStatus.APPROVED,
              decisionReason,
              decidedAt: new Date(),
              decidedById: authResult.user.id,
            },
          });

      await tx.consolidationCandidate.updateMany({
        where: {
          periodId,
          idSantri: student.idSantri,
          id: { not: member.id },
          status: CandidateStatus.PENDING,
        },
        data: {
          status: CandidateStatus.REJECTED,
          decisionReason: `Sudah ditetapkan di ${cabinet.name}`,
          decidedAt: new Date(),
          decidedById: authResult.user.id,
        },
      });

      await openOfficerTenure(tx, {
        periodId,
        positionType: OfficerPositionType.ANGGOTA,
        cabinetId: cabinet.id,
        cabinetName: cabinet.name,
        student,
        entrySource,
        entryNote: entryNote || decisionReason,
        createdById: authResult.user.id,
      });

      return { ok: true, positionType, cabinetId: cabinet.id, memberId: member.id };
    });

    emitManagementEvent({
      type: "midterm_changed",
      periodId,
      cabinetId,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menambahkan pengurus masuk"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
