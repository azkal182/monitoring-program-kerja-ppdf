import {
  ManagementPeriodStatus,
  MonthlyOverrideStatus,
  ReportingMethod,
  SessionStatus,
  TimelinessStatus,
  VerificationStatus,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { getJakartaNowParts } from "@/server/monthly-validation";

export interface EvaluationSessionItem {
  sessionId: string;
  scheduleDate: string;
  programId: string;
  programName: string;
  divisionId: string;
  divisionName: string;
  reportingMethod: ReportingMethod;
  status: SessionStatus;
  timelinessStatus: TimelinessStatus;
  lateMinutes: number;
  lateDays: number;
  isAutoClosed: boolean;
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  verifiedByName: string | null;
  reporterName: string;
  summaryNote: string | null;
  issueNote: string | null;
  followUpNote: string | null;
  targetScore: number;
  photosCount: number;
  documentsCount: number;
}

export interface EvaluationDivisionRow {
  divisionId: string;
  divisionName: string;
  totalSchedules: number;
  executedValid: number;
  executionRate: number;
  timedSessions: number;
  onTimeCount: number;
  punctualityRate: number;
  lateCount: number;
  totalLateMinutes: number;
  avgLateMinutes: number;
  totalLateDays: number;
  targetAchievementRate: number;
  verifiedCount: number;
  invalidCount: number;
  issueCount: number;
}

function computeSessionTargetScore(params: {
  method: ReportingMethod;
  status: SessionStatus;
  verificationStatus: VerificationStatus;
  checklistPayload: unknown;
  metricValue: number | null;
  targetMetricValue: number | null;
  progressPercent: number | null;
}): number {
  if (
    params.verificationStatus === VerificationStatus.INVALID ||
    params.status === SessionStatus.NOT_EXECUTED ||
    params.status === SessionStatus.INCOMPLETE ||
    params.status === SessionStatus.DRAFT
  ) {
    return 0;
  }

  switch (params.method) {
    case ReportingMethod.CHECKLIST: {
      if (
        Array.isArray(params.checklistPayload) &&
        params.checklistPayload.length > 0
      ) {
        const checked = params.checklistPayload.filter(
          (item) =>
            typeof item === "object" &&
            item !== null &&
            "checked" in item &&
            Boolean((item as { checked?: unknown }).checked)
        ).length;
        return Math.round((checked / params.checklistPayload.length) * 100);
      }
      return params.status === SessionStatus.PARTIAL ? 50 : 100;
    }

    case ReportingMethod.METRIC: {
      if (
        params.metricValue != null &&
        params.targetMetricValue != null &&
        params.targetMetricValue > 0
      ) {
        return Math.min(
          100,
          Math.round((params.metricValue / params.targetMetricValue) * 100)
        );
      }
      return params.status === SessionStatus.PARTIAL ? 50 : 100;
    }

    case ReportingMethod.PROGRESS: {
      if (params.progressPercent != null) {
        return Math.max(0, Math.min(100, params.progressPercent));
      }
      return params.status === SessionStatus.PARTIAL ? 50 : 100;
    }

    case ReportingMethod.DOCUMENTATION:
    default:
      return params.status === SessionStatus.PARTIAL ? 50 : 100;
  }
}

export async function getMonthlyEvaluationReport(params: {
  year?: number;
  month?: number;
  divisionId?: string | null;
}) {
  const today = getJakartaNowParts();
  const year = params.year ?? today.year;
  const month = params.month ?? today.month;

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
    select: {
      id: true,
      name: true,
      status: true,
      cabinets: {
        orderBy: [{ order: "asc" }, { name: "asc" }],
        select: {
          divisionId: true,
          name: true,
        },
      },
    },
  });

  if (!period) {
    return {
      period: null,
      year,
      month,
      evaluationLockedAt: null,
      evaluationLockedBy: null,
      overall: {
        totalSchedules: 0,
        executedValid: 0,
        executionRate: 0,
        punctualityRate: 0,
        lateCount: 0,
        avgLateMinutes: 0,
        targetAchievementRate: 0,
        verifiedCount: 0,
        invalidCount: 0,
        issueCount: 0,
      },
      divisions: [] as EvaluationDivisionRow[],
      sessions: [] as EvaluationSessionItem[],
    };
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStartUtc = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const monthEndUtc = new Date(
    Date.UTC(year, month - 1, daysInMonth, 23, 59, 59)
  );

  const [cycle, schedules] = await Promise.all([
    prisma.monthlyValidationCycle.findUnique({
      where: {
        periodId_year_month: { periodId: period.id, year, month },
      },
      include: {
        evaluationLockedBy: { select: { id: true, name: true } },
        overrides: true,
      },
    }),
    prisma.scheduleInstance.findMany({
      where: {
        date: {
          gte: monthStartUtc,
          lte: monthEndUtc,
        },
        program: {
          periodId: period.id,
          ...(params.divisionId ? { divisionId: params.divisionId } : {}),
        },
      },
      include: {
        program: {
          select: {
            id: true,
            name: true,
            divisionId: true,
            division: { select: { id: true, name: true } },
            reportingMethod: true,
            targetMetricValue: true,
          },
        },
        sessions: {
          include: {
            user: { select: { id: true, name: true } },
            verifiedBy: { select: { id: true, name: true } },
            _count: { select: { photos: true, documents: true } },
          },
          take: 1,
        },
      },
      orderBy: [{ date: "desc" }],
    }),
  ]);

  const overrideMap = new Map(
    (cycle?.overrides ?? []).map((ov) => [ov.programId, ov])
  );

  const divAccMap = new Map<
    string,
    {
      divisionId: string;
      divisionName: string;
      totalSchedules: number;
      executedValid: number;
      timedSessions: number;
      onTimeCount: number;
      lateCount: number;
      totalLateMinutes: number;
      totalLateDays: number;
      targetScoreSum: number;
      targetScoreCount: number;
      verifiedCount: number;
      invalidCount: number;
      issueCount: number;
    }
  >();

  for (const cab of period.cabinets) {
    if (params.divisionId && cab.divisionId !== params.divisionId) continue;
    divAccMap.set(cab.divisionId, {
      divisionId: cab.divisionId,
      divisionName: cab.name,
      totalSchedules: 0,
      executedValid: 0,
      timedSessions: 0,
      onTimeCount: 0,
      lateCount: 0,
      totalLateMinutes: 0,
      totalLateDays: 0,
      targetScoreSum: 0,
      targetScoreCount: 0,
      verifiedCount: 0,
      invalidCount: 0,
      issueCount: 0,
    });
  }

  const sessionItems: EvaluationSessionItem[] = [];

  for (const sched of schedules) {
    const divId = sched.program.divisionId;
    if (!divAccMap.has(divId)) {
      divAccMap.set(divId, {
        divisionId: divId,
        divisionName: sched.program.division.name,
        totalSchedules: 0,
        executedValid: 0,
        timedSessions: 0,
        onTimeCount: 0,
        lateCount: 0,
        totalLateMinutes: 0,
        totalLateDays: 0,
        targetScoreSum: 0,
        targetScoreCount: 0,
        verifiedCount: 0,
        invalidCount: 0,
        issueCount: 0,
      });
    }

    const acc = divAccMap.get(divId)!;
    acc.totalSchedules++;

    const s = sched.sessions[0];
    if (!s) continue;

    const ov = overrideMap.get(sched.program.id);
    const effectiveTargetMetric =
      ov?.status === MonthlyOverrideStatus.ADJUSTED &&
      ov.overrideTargetMetric != null
        ? ov.overrideTargetMetric
        : sched.program.targetMetricValue;

    const isValidExecuted =
      s.verificationStatus !== VerificationStatus.INVALID &&
      (s.status === SessionStatus.COMPLETED ||
        s.status === SessionStatus.PARTIAL ||
        s.status === SessionStatus.COMPLETED_WITH_ISSUE);

    if (isValidExecuted) {
      acc.executedValid++;
    }

    if (s.verificationStatus === VerificationStatus.VERIFIED) {
      acc.verifiedCount++;
    } else if (s.verificationStatus === VerificationStatus.INVALID) {
      acc.invalidCount++;
    }

    if (
      s.issueNote ||
      s.status === SessionStatus.COMPLETED_WITH_ISSUE ||
      s.status === SessionStatus.PARTIAL
    ) {
      acc.issueCount++;
    }

    if (
      s.verificationStatus !== VerificationStatus.INVALID &&
      s.timelinessStatus !== TimelinessStatus.NOT_APPLICABLE &&
      s.status !== SessionStatus.DRAFT &&
      s.status !== SessionStatus.NOT_EXECUTED
    ) {
      acc.timedSessions++;
      if (
        s.timelinessStatus === TimelinessStatus.ON_TIME ||
        s.timelinessStatus === TimelinessStatus.ON_TIME_GRACE
      ) {
        acc.onTimeCount++;
      } else if (s.timelinessStatus === TimelinessStatus.LATE) {
        acc.lateCount++;
        acc.totalLateMinutes += s.lateMinutes;
        acc.totalLateDays += s.lateDays;
      }
    }

    const targetScore = computeSessionTargetScore({
      method: sched.program.reportingMethod,
      status: s.status,
      verificationStatus: s.verificationStatus,
      checklistPayload: s.checklistPayload,
      metricValue: s.metricValue,
      targetMetricValue: effectiveTargetMetric,
      progressPercent: s.progressPercent,
    });

    if (s.status !== SessionStatus.DRAFT) {
      acc.targetScoreSum += targetScore;
      acc.targetScoreCount++;
    }

    sessionItems.push({
      sessionId: s.id,
      scheduleDate: sched.date.toISOString(),
      programId: sched.program.id,
      programName: sched.program.name,
      divisionId: divId,
      divisionName: sched.program.division.name,
      reportingMethod: sched.program.reportingMethod,
      status: s.status,
      timelinessStatus: s.timelinessStatus,
      lateMinutes: s.lateMinutes,
      lateDays: s.lateDays,
      isAutoClosed: s.isAutoClosed,
      verificationStatus: s.verificationStatus,
      verificationNote: s.verificationNote,
      verifiedByName: s.verifiedBy?.name ?? null,
      reporterName: s.user.name,
      summaryNote: s.summaryNote,
      issueNote: s.issueNote,
      followUpNote: s.followUpNote,
      targetScore,
      photosCount: s._count.photos,
      documentsCount: s._count.documents,
    });
  }

  const divisions: EvaluationDivisionRow[] = Array.from(divAccMap.values()).map(
    (acc) => ({
      divisionId: acc.divisionId,
      divisionName: acc.divisionName,
      totalSchedules: acc.totalSchedules,
      executedValid: acc.executedValid,
      executionRate:
        acc.totalSchedules > 0
          ? Math.round((acc.executedValid / acc.totalSchedules) * 100)
          : 0,
      timedSessions: acc.timedSessions,
      onTimeCount: acc.onTimeCount,
      punctualityRate:
        acc.timedSessions > 0
          ? Math.round((acc.onTimeCount / acc.timedSessions) * 100)
          : 100,
      lateCount: acc.lateCount,
      totalLateMinutes: acc.totalLateMinutes,
      avgLateMinutes:
        acc.lateCount > 0 ? Math.round(acc.totalLateMinutes / acc.lateCount) : 0,
      totalLateDays: acc.totalLateDays,
      targetAchievementRate:
        acc.targetScoreCount > 0
          ? Math.round(acc.targetScoreSum / acc.targetScoreCount)
          : 0,
      verifiedCount: acc.verifiedCount,
      invalidCount: acc.invalidCount,
      issueCount: acc.issueCount,
    })
  );

  const totalSchedules = divisions.reduce((s, d) => s + d.totalSchedules, 0);
  const executedValid = divisions.reduce((s, d) => s + d.executedValid, 0);
  const timedSessions = divisions.reduce((s, d) => s + d.timedSessions, 0);
  const onTimeCount = divisions.reduce((s, d) => s + d.onTimeCount, 0);
  const lateCount = divisions.reduce((s, d) => s + d.lateCount, 0);
  const totalLateMinutes = divisions.reduce((s, d) => s + d.totalLateMinutes, 0);
  const verifiedCount = divisions.reduce((s, d) => s + d.verifiedCount, 0);
  const invalidCount = divisions.reduce((s, d) => s + d.invalidCount, 0);
  const issueCount = divisions.reduce((s, d) => s + d.issueCount, 0);

  const scoredDivisions = divisions.filter((d) => d.totalSchedules > 0);
  const targetAchievementRate =
    scoredDivisions.length > 0
      ? Math.round(
          scoredDivisions.reduce((s, d) => s + d.targetAchievementRate, 0) /
            scoredDivisions.length
        )
      : 0;

  return {
    period: {
      id: period.id,
      name: period.name,
      status: period.status,
    },
    year,
    month,
    evaluationLockedAt: cycle?.evaluationLockedAt ?? null,
    evaluationLockedBy: cycle?.evaluationLockedBy ?? null,
    overall: {
      totalSchedules,
      executedValid,
      executionRate:
        totalSchedules > 0 ? Math.round((executedValid / totalSchedules) * 100) : 0,
      punctualityRate:
        timedSessions > 0 ? Math.round((onTimeCount / timedSessions) * 100) : 100,
      lateCount,
      avgLateMinutes: lateCount > 0 ? Math.round(totalLateMinutes / lateCount) : 0,
      targetAchievementRate,
      verifiedCount,
      invalidCount,
      issueCount,
    },
    divisions,
    sessions: sessionItems,
  };
}
