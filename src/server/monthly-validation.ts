import {
  ManagementPeriodStatus,
  MonthlyOverrideStatus,
  MonthlyValidationCycleStatus,
  RpkApprovalStatus,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { formatInJakarta, startOfJakartaDayUtc } from "@/lib/timezone";

export interface JakartaDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function getJakartaNowParts(now: Date = new Date()): JakartaDateParts {
  return {
    year: Number(formatInJakarta(now, "yyyy")),
    month: Number(formatInJakarta(now, "M")),
    day: Number(formatInJakarta(now, "d")),
  };
}

export function getNextMonth(year: number, month: number) {
  if (month === 12) return { year: year + 1, month: 1 };
  return { year, month: month + 1 };
}

/**
 * Default target month for Monthly Validation:
 * - On days 25..31: defaults to NEXT month (normal validation window).
 * - On days 1..24: defaults to CURRENT month (monitoring / mid-month emergency adjustment).
 */
export function getDefaultValidationTarget(now: Date = new Date()) {
  const today = getJakartaNowParts(now);
  const isNormalWindow = today.day >= 25;
  const target = isNormalWindow
    ? getNextMonth(today.year, today.month)
    : { year: today.year, month: today.month };

  return {
    today,
    isNormalWindow,
    targetYear: target.year,
    targetMonth: target.month,
  };
}

export function isEditableWindowForMonth(params: {
  targetYear: number;
  targetMonth: number;
  cycleStatus: MonthlyValidationCycleStatus | null;
  evaluationLockedAt: Date | null;
  now?: Date;
}): {
  canEdit: boolean;
  isCurrentMonth: boolean;
  isNextMonth: boolean;
  isNormalWindow: boolean;
  reason: string;
} {
  if (params.evaluationLockedAt) {
    return {
      canEdit: false,
      isCurrentMonth: false,
      isNextMonth: false,
      isNormalWindow: false,
      reason: "Evaluasi bulan ini sudah ditutup/dikunci.",
    };
  }

  const today = getJakartaNowParts(params.now);
  const next = getNextMonth(today.year, today.month);
  const isCurrentMonth =
    params.targetYear === today.year && params.targetMonth === today.month;
  const isNextMonth =
    params.targetYear === next.year && params.targetMonth === next.month;
  const isNormalWindow = isNextMonth && today.day >= 25;

  if (params.cycleStatus === MonthlyValidationCycleStatus.REOPENED_MIDMONTH) {
    return {
      canEdit: true,
      isCurrentMonth,
      isNextMonth,
      isNormalWindow,
      reason:
        "Sesi penyesuaian dadakan sedang dibuka oleh Admin (berlaku maju mulai hari ini).",
    };
  }

  if (params.cycleStatus === MonthlyValidationCycleStatus.CLOSED) {
    return {
      canEdit: false,
      isCurrentMonth,
      isNextMonth,
      isNormalWindow,
      reason:
        "Siklus validasi bulan ini sudah ditutup. Admin dapat membuka penyesuaian jika ada rapat dadakan.",
    };
  }

  if (isNormalWindow) {
    return {
      canEdit: true,
      isCurrentMonth,
      isNextMonth,
      isNormalWindow,
      reason: "Jendela validasi normal (tanggal 25–akhir bulan) sedang aktif.",
    };
  }

  if (isNextMonth) {
    return {
      canEdit: true,
      isCurrentMonth,
      isNextMonth,
      isNormalWindow,
      reason:
        "Persiapan validasi bulan depan (jendela resmi mulai tanggal 25).",
    };
  }

  // Current month or past month without REOPENED_MIDMONTH
  if (isCurrentMonth) {
    return {
      canEdit: false,
      isCurrentMonth,
      isNextMonth,
      isNormalWindow,
      reason:
        "Bulan berjalan sedang aktif (Auto-Carryover). Klik 'Buka Penyesuaian Bulan Ini' jika ada rapat dadakan.",
    };
  }

  return {
    canEdit: false,
    isCurrentMonth,
    isNextMonth,
    isNormalWindow,
    reason: "Bulan sudah berlalu dan tidak dapat diubah.",
  };
}

export async function getMonthlyValidationWorkspace(params: {
  year?: number;
  month?: number;
  divisionId?: string | null;
}) {
  const defaults = getDefaultValidationTarget();
  const year = params.year ?? defaults.targetYear;
  const month = params.month ?? defaults.targetMonth;

  const period = await prisma.managementPeriod.findFirst({
    where: {
      status: {
        in: [
          ManagementPeriodStatus.OPERATIONAL,
          ManagementPeriodStatus.PLANNING,
        ],
      },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      status: true,
      isRpkRatified: true,
      cabinets: {
        orderBy: [{ order: "asc" }, { name: "asc" }],
        select: {
          id: true,
          divisionId: true,
          name: true,
          headName: true,
        },
      },
    },
  });

  if (!period) {
    return {
      period: null,
      year,
      month,
      today: defaults.today,
      windowInfo: {
        canEdit: false,
        isCurrentMonth: false,
        isNextMonth: false,
        isNormalWindow: defaults.isNormalWindow,
        reason: "Belum ada periode operasional atau masa raker yang aktif.",
      },
      cycle: null,
      divisions: [],
      programs: [],
      summary: {
        totalPrograms: 0,
        validatedCount: 0,
        autoContinuedCount: 0,
        continueCount: 0,
        adjustedCount: 0,
        pausedCount: 0,
        addedIncidentalCount: 0,
      },
    };
  }

  const [cycle, programsRaw] = await Promise.all([
    prisma.monthlyValidationCycle.findUnique({
      where: {
        periodId_year_month: {
          periodId: period.id,
          year,
          month,
        },
      },
      include: {
        evaluationLockedBy: { select: { id: true, name: true } },
        overrides: {
          include: {
            submittedBy: { select: { id: true, name: true } },
            approvedBy: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.program.findMany({
      where: {
        periodId: period.id,
        rpkStatus: RpkApprovalStatus.APPROVED,
        isActive: true,
        ...(params.divisionId ? { divisionId: params.divisionId } : {}),
      },
      orderBy: [{ division: { name: "asc" } }, { scheduleType: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        mechanism: true,
        targetOutcome: true,
        scheduleType: true,
        scheduleDays: true,
        scheduleMonthDays: true,
        customDates: true,
        scheduleTime: true,
        reportingMethod: true,
        timingMode: true,
        graceMinutes: true,
        requireLiveCamera: true,
        targetMetricValue: true,
        targetMetricUnit: true,
        divisionId: true,
        division: { select: { id: true, name: true } },
      },
    }),
  ]);

  const overrideMap = new Map(
    (cycle?.overrides ?? []).map((ov) => [ov.programId, ov])
  );

  const programs = programsRaw.map((p) => {
    const ov = overrideMap.get(p.id) ?? null;
    return {
      ...p,
      effectiveStatus: ov?.status ?? MonthlyOverrideStatus.AUTO_CONTINUED,
      override: ov,
    };
  });

  let continueCount = 0;
  let adjustedCount = 0;
  let pausedCount = 0;
  let addedIncidentalCount = 0;
  let autoContinuedCount = 0;

  for (const p of programs) {
    switch (p.effectiveStatus) {
      case MonthlyOverrideStatus.CONTINUE:
        continueCount++;
        break;
      case MonthlyOverrideStatus.ADJUSTED:
        adjustedCount++;
        break;
      case MonthlyOverrideStatus.PAUSED:
        pausedCount++;
        break;
      case MonthlyOverrideStatus.ADDED_INCIDENTAL:
        addedIncidentalCount++;
        break;
      case MonthlyOverrideStatus.AUTO_CONTINUED:
      default:
        autoContinuedCount++;
        break;
    }
  }

  const windowInfo = isEditableWindowForMonth({
    targetYear: year,
    targetMonth: month,
    cycleStatus: cycle?.status ?? null,
    evaluationLockedAt: cycle?.evaluationLockedAt ?? null,
  });

  return {
    period: {
      id: period.id,
      name: period.name,
      status: period.status,
      isRpkRatified: period.isRpkRatified,
    },
    year,
    month,
    today: defaults.today,
    windowInfo,
    cycle: cycle
      ? {
          id: cycle.id,
          status: cycle.status,
          openedAt: cycle.openedAt,
          closedAt: cycle.closedAt,
          reopenedAt: cycle.reopenedAt,
          reopenedReason: cycle.reopenedReason,
          evaluationLockedAt: cycle.evaluationLockedAt,
          evaluationLockedBy: cycle.evaluationLockedBy,
        }
      : null,
    divisions: period.cabinets,
    programs,
    summary: {
      totalPrograms: programs.length,
      validatedCount: programs.length - autoContinuedCount,
      autoContinuedCount,
      continueCount,
      adjustedCount,
      pausedCount,
      addedIncidentalCount,
    },
  };
}

export async function ensureValidationCycle(
  periodId: string,
  year: number,
  month: number
) {
  return prisma.monthlyValidationCycle.upsert({
    where: {
      periodId_year_month: { periodId, year, month },
    },
    create: {
      periodId,
      year,
      month,
      status: MonthlyValidationCycleStatus.OPEN,
    },
    update: {},
  });
}

export function getTodayJakartaDateUtc() {
  return startOfJakartaDayUtc(new Date());
}
