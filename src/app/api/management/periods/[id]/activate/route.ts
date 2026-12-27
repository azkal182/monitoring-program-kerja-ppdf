import { NextRequest, NextResponse } from "next/server";
import { ManagementPeriodStatus, Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;

    const activated = await prisma.$transaction(async (tx) => {
      const target = await tx.managementPeriod.findUnique({
        where: { id },
        include: {
          cabinets: { select: { divisionId: true } },
        },
      });
      if (!target) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }

      if (target.status === ManagementPeriodStatus.OPERATIONAL) {
        return target;
      }

      if (!target.isRatified) {
        throw new ManagementError(
          "Periode harus disahkan terlebih dahulu sebelum dijadikan operasional.",
          409
        );
      }

      await tx.managementPeriod.updateMany({
        where: {
          status: ManagementPeriodStatus.OPERATIONAL,
          id: { not: id },
        },
        data: {
          status: ManagementPeriodStatus.ARCHIVED,
          isActive: false,
        },
      });

      const activeDivisionIds = target.cabinets.map((c) => c.divisionId);
      if (activeDivisionIds.length > 0) {
        await tx.division.updateMany({
          where: { id: { in: activeDivisionIds } },
          data: { isActive: true },
        });
      }
      await tx.division.updateMany({
        where: {
          ...(activeDivisionIds.length > 0
            ? { id: { notIn: activeDivisionIds } }
            : {}),
          isActive: true,
        },
        data: { isActive: false },
      });

      return tx.managementPeriod.update({
        where: { id },
        data: {
          status: ManagementPeriodStatus.OPERATIONAL,
          isActive: true,
          operationalStartedAt: target.operationalStartedAt ?? new Date(),
        },
      });
    });

    return NextResponse.json(activated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengaktifkan periode kepengurusan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
