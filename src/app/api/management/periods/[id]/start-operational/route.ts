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

    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.managementPeriod.findUnique({
        where: { id },
        include: {
          cabinets: {
            select: { divisionId: true },
          },
          _count: {
            select: { programs: true },
          },
        },
      });

      if (!target) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }

      if (target.status === ManagementPeriodStatus.OPERATIONAL) {
        return {
          period: target,
          archivedPreviousCount: 0,
          deactivatedDivisionsCount: 0,
        };
      }

      if (!target.isRatified) {
        throw new ManagementError(
          "Hasil rapat konsolidasi periode ini harus disahkan terlebih dahulu sebelum memulai operasional.",
          409
        );
      }

      if (target.status !== ManagementPeriodStatus.PLANNING) {
        throw new ManagementError(
          "Hanya periode pada tahap Raker (PLANNING) yang dapat diaktifkan menjadi operasional.",
          409
        );
      }

      // Archive any currently operational period(s)
      const archivedPrev = await tx.managementPeriod.updateMany({
        where: {
          status: ManagementPeriodStatus.OPERATIONAL,
          id: { not: id },
        },
        data: {
          status: ManagementPeriodStatus.ARCHIVED,
          isActive: false,
        },
      });

      // Sync divisions: activate those used in this period's cabinets, deactivate unused ones
      const activeDivisionIds = target.cabinets.map((c) => c.divisionId);
      if (activeDivisionIds.length > 0) {
        await tx.division.updateMany({
          where: { id: { in: activeDivisionIds } },
          data: { isActive: true },
        });
      }

      const deactivatedDivs = await tx.division.updateMany({
        where: {
          ...(activeDivisionIds.length > 0
            ? { id: { notIn: activeDivisionIds } }
            : {}),
          isActive: true,
        },
        data: { isActive: false },
      });

      const updated = await tx.managementPeriod.update({
        where: { id },
        data: {
          status: ManagementPeriodStatus.OPERATIONAL,
          isActive: true,
          operationalStartedAt: target.operationalStartedAt ?? new Date(),
        },
      });

      return {
        period: updated,
        archivedPreviousCount: archivedPrev.count,
        deactivatedDivisionsCount: deactivatedDivs.count,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memulai operasional periode"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
