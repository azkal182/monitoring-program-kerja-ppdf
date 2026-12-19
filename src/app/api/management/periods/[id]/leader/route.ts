import { NextRequest, NextResponse } from "next/server";
import { OfficerEntrySource, OfficerPositionType, Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { setPeriodLeaderSchema } from "@/lib/validations/management";
import {
  assertPeriodNotRatified,
  assertStudentAvailableForPosition,
  closeOfficerTenure,
  handleManagementError,
  ManagementError,
  openOfficerTenure,
  rejectPendingProposalsForAppointedLeader,
  requireManagementRole,
  resolveSidafaStudent,
} from "@/server/management";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const parsed = setPeriodLeaderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { idSantri } = parsed.data;

    if (!idSantri) {
      const updated = await prisma.$transaction(async (tx) => {
        const period = await tx.managementPeriod.findUnique({ where: { id } });
        if (!period) {
          throw new ManagementError("Periode tidak ditemukan", 404);
        }
        assertPeriodNotRatified(period);

        if (period.leaderIdSantri) {
          await closeOfficerTenure(tx, {
            periodId: id,
            positionType: OfficerPositionType.KETUA_PONDOK,
            idSantri: period.leaderIdSantri,
            exitReason: "Dilepas dari jabatan Ketua Pondok",
            endedById: authResult.user.id,
          });
        }

        return tx.managementPeriod.update({
          where: { id },
          data: {
            leaderIdSantri: null,
            leaderNis: null,
            leaderName: null,
            leaderAddress: null,
            leaderSidafaStatus: null,
            leaderBoyong: null,
          },
        });
      });
      return NextResponse.json(updated);
    }

    const student = await resolveSidafaStudent(idSantri);

    const updated = await prisma.$transaction(async (tx) => {
      const period = await tx.managementPeriod.findUnique({ where: { id } });
      if (!period) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }
      assertPeriodNotRatified(period);

      await assertStudentAvailableForPosition(tx, id, student.idSantri, {
        ignoreLeader: true,
      });

      if (period.leaderIdSantri && period.leaderIdSantri !== student.idSantri) {
        await closeOfficerTenure(tx, {
          periodId: id,
          positionType: OfficerPositionType.KETUA_PONDOK,
          idSantri: period.leaderIdSantri,
          exitReason: "Diganti sebelum pengesahan",
          endedById: authResult.user.id,
        });
      }

      await rejectPendingProposalsForAppointedLeader(
        tx,
        id,
        student.idSantri,
        "Ditetapkan sebagai Ketua Pondok",
        authResult.user.id
      );

      await openOfficerTenure(tx, {
        periodId: id,
        positionType: OfficerPositionType.KETUA_PONDOK,
        student,
        entrySource: OfficerEntrySource.PENETAPAN_AWAL,
        createdById: authResult.user.id,
      });

      return tx.managementPeriod.update({
        where: { id },
        data: {
          leaderIdSantri: student.idSantri,
          leaderNis: student.nis,
          leaderName: student.nama,
          leaderAddress: student.alamat,
          leaderSidafaStatus: student.status,
          leaderBoyong: student.boyong,
        },
      });
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menetapkan Ketua Pondok"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
