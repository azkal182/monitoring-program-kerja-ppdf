import { NextRequest, NextResponse } from "next/server";
import {
  MonthlyValidationCycleStatus,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { monthlyOverrideSchema } from "@/lib/validations/rpk";
import { startOfJakartaDayUtc } from "@/lib/timezone";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import {
  ensureValidationCycle,
  getTodayJakartaDateUtc,
  isEditableWindowForMonth,
} from "@/server/monthly-validation";

export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const body = await request.json();
    const { year, month, ...overrideBody } = body ?? {};
    const parsed = monthlyOverrideSchema.safeParse(overrideBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data validasi tidak valid" },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    ) {
      throw new ManagementError("Bulan dan tahun validasi tidak valid", 400);
    }

    const program = await prisma.program.findUnique({
      where: { id: parsed.data.programId },
      select: {
        id: true,
        periodId: true,
        divisionId: true,
      },
    });

    if (!program || !program.periodId) {
      throw new ManagementError("Program kerja tidak ditemukan", 404);
    }

    const isAdmin = authResult.user.role === Role.ADMIN;
    if (!isAdmin && program.divisionId !== authResult.user.divisionId) {
      throw new ManagementError(
        "Anda hanya dapat memvalidasi program kerja divisi Anda sendiri",
        403
      );
    }

    const existingCycle = await prisma.monthlyValidationCycle.findUnique({
      where: {
        periodId_year_month: {
          periodId: program.periodId,
          year,
          month,
        },
      },
    });

    const windowInfo = isEditableWindowForMonth({
      targetYear: year,
      targetMonth: month,
      cycleStatus: existingCycle?.status ?? null,
      evaluationLockedAt: existingCycle?.evaluationLockedAt ?? null,
    });

    if (!windowInfo.canEdit) {
      throw new ManagementError(windowInfo.reason, 403);
    }

    const cycle =
      existingCycle ?? (await ensureValidationCycle(program.periodId, year, month));

    // Forward-only effective date when cycle is reopened mid-month
    let effectiveFrom: Date | null = null;
    if (parsed.data.effectiveFrom) {
      effectiveFrom = startOfJakartaDayUtc(parsed.data.effectiveFrom);
    } else if (cycle.status === MonthlyValidationCycleStatus.REOPENED_MIDMONTH) {
      effectiveFrom = getTodayJakartaDateUtc();
    }

    const saved = await prisma.monthlyProgramOverride.upsert({
      where: {
        cycleId_programId: {
          cycleId: cycle.id,
          programId: program.id,
        },
      },
      create: {
        cycleId: cycle.id,
        programId: program.id,
        status: parsed.data.status,
        overrideScheduleTime: parsed.data.overrideScheduleTime || null,
        overrideDays: parsed.data.overrideDays ?? [],
        overrideMonthDays: parsed.data.overrideMonthDays ?? [],
        overrideCustomDates: (parsed.data.overrideCustomDates ?? []).map(
          (d) => new Date(d)
        ),
        overrideTargetMetric: parsed.data.overrideTargetMetric ?? null,
        note: parsed.data.note || null,
        effectiveFrom,
        submittedById: authResult.user.id,
        approvedById: isAdmin ? authResult.user.id : null,
        approvedAt: isAdmin ? new Date() : null,
      },
      update: {
        status: parsed.data.status,
        overrideScheduleTime: parsed.data.overrideScheduleTime || null,
        overrideDays: parsed.data.overrideDays ?? [],
        overrideMonthDays: parsed.data.overrideMonthDays ?? [],
        overrideCustomDates: (parsed.data.overrideCustomDates ?? []).map(
          (d) => new Date(d)
        ),
        overrideTargetMetric: parsed.data.overrideTargetMetric ?? null,
        note: parsed.data.note || null,
        effectiveFrom,
        submittedById: authResult.user.id,
        approvedById: isAdmin ? authResult.user.id : null,
        approvedAt: isAdmin ? new Date() : null,
      },
    });

    return NextResponse.json(saved);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menyimpan validasi program kerja bulanan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
