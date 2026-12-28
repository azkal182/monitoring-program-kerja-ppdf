import { NextRequest, NextResponse } from "next/server";
import { ManagementPeriodStatus, Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;

    const period = await prisma.managementPeriod.findUnique({ where: { id } });
    if (!period) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }

    if (!period.isRatified) {
      return NextResponse.json(period);
    }

    const nextStatus =
      period.status === ManagementPeriodStatus.PLANNING
        ? ManagementPeriodStatus.CONSOLIDATION
        : period.status;

    const updated = await prisma.managementPeriod.update({
      where: { id },
      data: {
        status: nextStatus,
        isRatified: false,
        // Keep isSubmissionLocked = true so coordinators cannot mutate while Admin revises
      },
    });

    emitManagementEvent({
      type: "period_unratified",
      periodId: id,
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal membuka revisi pengesahan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
