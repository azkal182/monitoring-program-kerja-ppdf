import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { updatePeriodCabinetSchema } from "@/lib/validations/management";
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
import { emitManagementEvent } from "@/server/management-events";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ cabinetId: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { cabinetId } = await params;
    const body = await request.json();
    const parsed = updatePeriodCabinetSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { name, hasMembers, memberQuota, order, headIdSantri } = parsed.data;

    const student =
      headIdSantri && headIdSantri.length > 0
        ? await resolveSidafaStudent(headIdSantri)
        : null;

    const updated = await prisma.$transaction(async (tx) => {
      const cabinet = await tx.periodCabinet.findUnique({
        where: { id: cabinetId },
        include: {
          period: { select: { isActive: true, isRatified: true } },
          division: { select: { id: true, name: true } },
        },
      });

      if (!cabinet) {
        throw new ManagementError("Kabinet tidak ditemukan", 404);
      }
      assertPeriodNotRatified(cabinet.period);

      if (hasMembers === false && cabinet.hasMembers) {
        const activeMembersCount = await tx.consolidationCandidate.count({
          where: {
            cabinetId,
            status: { in: [CandidateStatus.APPROVED, CandidateStatus.PENDING] },
          },
        });
        if (activeMembersCount > 0) {
          throw new ManagementError(
            "Kabinet masih memiliki anggota atau kandidat menunggu. Selesaikan atau keluarkan terlebih dahulu sebelum mengubah ke kabinet tanpa anggota.",
            409
          );
        }
      }

      if (headIdSantri === null && cabinet.headIdSantri) {
        await closeOfficerTenure(tx, {
          periodId: cabinet.periodId,
          positionType: OfficerPositionType.KETUA_KABINET,
          cabinetId: cabinet.id,
          idSantri: cabinet.headIdSantri,
          exitReason: `Dilepas dari jabatan Ketua ${cabinet.name}`,
          endedById: authResult.user.id,
        });
      }

      if (headIdSantri !== undefined && student) {
        await assertStudentAvailableForPosition(
          tx,
          cabinet.periodId,
          student.idSantri,
          { ignoreCabinetHeadId: cabinetId }
        );

        if (cabinet.headIdSantri && cabinet.headIdSantri !== student.idSantri) {
          await closeOfficerTenure(tx, {
            periodId: cabinet.periodId,
            positionType: OfficerPositionType.KETUA_KABINET,
            cabinetId: cabinet.id,
            idSantri: cabinet.headIdSantri,
            exitReason: "Diganti sebelum pengesahan",
            endedById: authResult.user.id,
          });
        }

        await rejectPendingProposalsForAppointedLeader(
          tx,
          cabinet.periodId,
          student.idSantri,
          `Ditetapkan sebagai Ketua ${name?.trim() || cabinet.name}`,
          authResult.user.id
        );

        await openOfficerTenure(tx, {
          periodId: cabinet.periodId,
          positionType: OfficerPositionType.KETUA_KABINET,
          cabinetId: cabinet.id,
          cabinetName: name?.trim() || cabinet.name,
          student,
          entrySource: OfficerEntrySource.PENETAPAN_AWAL,
          createdById: authResult.user.id,
        });
      }

      const finalHasMembers =
        hasMembers !== undefined ? hasMembers : cabinet.hasMembers;

      if (
        name !== undefined &&
        cabinet.period.isActive &&
        name !== cabinet.division.name
      ) {
        const duplicateDivision = await tx.division.findFirst({
          where: { name, NOT: { id: cabinet.divisionId } },
          select: { id: true },
        });
        if (duplicateDivision) {
          throw new ManagementError(
            "Nama departemen/kabinet sudah digunakan oleh departemen lain",
            400
          );
        }

        await tx.division.update({
          where: { id: cabinet.divisionId },
          data: {
            name,
            ...(hasMembers !== undefined && {
              defaultHasMembers: hasMembers,
            }),
          },
        });
      } else if (
        cabinet.period.isActive &&
        hasMembers !== undefined &&
        hasMembers !== cabinet.hasMembers
      ) {
        await tx.division.update({
          where: { id: cabinet.divisionId },
          data: { defaultHasMembers: hasMembers },
        });
      }

      if (name !== undefined && name !== cabinet.name) {
        await tx.periodOfficerHistory.updateMany({
          where: {
            cabinetId,
            isActive: true,
          },
          data: {
            cabinetName: name,
          },
        });
      }

      return tx.periodCabinet.update({
        where: { id: cabinetId },
        data: {
          ...(name !== undefined && { name }),
          ...(hasMembers !== undefined && { hasMembers }),
          ...(memberQuota !== undefined && {
            memberQuota: finalHasMembers ? memberQuota : null,
          }),
          ...(hasMembers === false && { memberQuota: null }),
          ...(order !== undefined && { order }),
          ...(headIdSantri === null && {
            headIdSantri: null,
            headNis: null,
            headName: null,
            headAddress: null,
            headSidafaStatus: null,
            headBoyong: null,
          }),
          ...(student && {
            headIdSantri: student.idSantri,
            headNis: student.nis,
            headName: student.nama,
            headAddress: student.alamat,
            headSidafaStatus: student.status,
            headBoyong: student.boyong,
          }),
        },
        include: {
          division: { select: { id: true, name: true, isActive: true } },
        },
      });
    });

    emitManagementEvent({
      type: "cabinet_updated",
      periodId: updated.periodId,
      cabinetId,
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memperbarui data kabinet"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ cabinetId: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { cabinetId } = await params;

    await prisma.$transaction(async (tx) => {
      const cabinet = await tx.periodCabinet.findUnique({
        where: { id: cabinetId },
        include: {
          period: { select: { isActive: true, isRatified: true } },
          division: { select: { id: true, name: true } },
        },
      });
      if (!cabinet) {
        throw new ManagementError("Kabinet tidak ditemukan", 404);
      }
      assertPeriodNotRatified(cabinet.period);

      if (cabinet.headIdSantri) {
        throw new ManagementError(
          "Kabinet masih memiliki Ketua Kabinet. Keluarkan atau lepas Ketua Kabinet terlebih dahulu sebelum menghapus kabinet.",
          409
        );
      }

      const approvedCount = await tx.consolidationCandidate.count({
        where: {
          cabinetId,
          status: CandidateStatus.APPROVED,
        },
      });

      if (approvedCount > 0) {
        throw new ManagementError(
          "Kabinet masih memiliki anggota yang telah ditetapkan. Keluarkan anggota terlebih dahulu.",
          409
        );
      }

      await closeOfficerTenure(tx, {
        periodId: cabinet.periodId,
        positionType: OfficerPositionType.KETUA_KABINET,
        cabinetId: cabinet.id,
        exitReason: `Kabinet ${cabinet.name} dihapus dari periode`,
        endedById: authResult.user.id,
      });

      await tx.periodCabinet.delete({
        where: { id: cabinetId },
      });
    });

    emitManagementEvent({
      type: "cabinet_deleted",
      cabinetId,
    });

    return NextResponse.json({ message: "Kabinet berhasil dihapus dari periode" });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menghapus kabinet dari periode"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
