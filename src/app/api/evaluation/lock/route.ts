import { NextRequest, NextResponse } from "next/server";
import { ManagementPeriodStatus, Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { lockMonthlyEvaluationSchema } from "@/lib/validations/rpk";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { ensureValidationCycle } from "@/server/monthly-validation";

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const body = await request.json();
    const parsed = lockMonthlyEvaluationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const period = await prisma.managementPeriod.findFirst({
      where: {
        status: {
          in: [
            ManagementPeriodStatus.OPERATIONAL,
            ManagementPeriodStatus.PLANNING,
            ManagementPeriodStatus.ARCHIVED,
          ],
        },
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      select: { id: true },
    });

    if (!period) {
      throw new ManagementError("Periode kepengurusan tidak ditemukan", 404);
    }

    const cycle = await ensureValidationCycle(
      period.id,
      parsed.data.year,
      parsed.data.month
    );

    const updated = await prisma.monthlyValidationCycle.update({
      where: { id: cycle.id },
      data: parsed.data.lock
        ? {
            evaluationLockedAt: new Date(),
            evaluationLockedById: authResult.user.id,
          }
        : {
            evaluationLockedAt: null,
            evaluationLockedById: null,
          },
      select: {
        id: true,
        evaluationLockedAt: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengubah status tutup buku evaluasi"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
