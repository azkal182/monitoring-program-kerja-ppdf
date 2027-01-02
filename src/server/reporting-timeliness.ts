import prisma from "@/lib/prisma";
import {
  MonthlyOverrideStatus,
  SessionStatus,
  TimelinessStatus,
  TimingMode,
} from "@/generated/prisma/enums";
import {
  formatInJakarta,
  getJakartaDateKey,
  startOfJakartaDayUtc,
} from "@/lib/timezone";

export interface TimelinessResult {
  timelinessStatus: TimelinessStatus;
  lateMinutes: number;
  lateDays: number;
}

/**
 * Resolve effective scheduleTime ("HH:mm") for a program on a given date,
 * respecting any active ADJUSTED MonthlyProgramOverride.
 */
export async function getEffectiveScheduleTime(params: {
  programId: string;
  periodId: string | null;
  defaultScheduleTime: string | null;
  slotTime?: string | null;
  scheduleDate: Date;
}): Promise<string | null> {
  // Multi-shift slotTime takes precedence when explicitly set on ScheduleInstance
  if (params.slotTime && params.slotTime.trim().length > 0) {
    return params.slotTime.trim();
  }
  if (!params.periodId) return params.defaultScheduleTime;

  const year = Number(formatInJakarta(params.scheduleDate, "yyyy"));
  const month = Number(formatInJakarta(params.scheduleDate, "M"));

  const cycle = await prisma.monthlyValidationCycle.findUnique({
    where: {
      periodId_year_month: {
        periodId: params.periodId,
        year,
        month,
      },
    },
    select: {
      overrides: {
        where: { programId: params.programId },
        take: 1,
      },
    },
  });

  const override = cycle?.overrides[0];
  if (
    override &&
    override.status === MonthlyOverrideStatus.ADJUSTED &&
    override.overrideScheduleTime
  ) {
    const scheduleDayUtc = startOfJakartaDayUtc(params.scheduleDate).getTime();
    const effectiveOk =
      !override.effectiveFrom ||
      scheduleDayUtc >= startOfJakartaDayUtc(override.effectiveFrom).getTime();
    if (effectiveOk) {
      return override.overrideScheduleTime;
    }
  }

  return params.defaultScheduleTime;
}

/**
 * Build a UTC Date corresponding to YYYY-MM-DD HH:mm:ss in Asia/Jakarta (+07:00).
 */
function buildJakartaTimestamp(dateKey: string, hhmm: string): Date {
  const [hh, mm] = hhmm.split(":").map((v) => v.padStart(2, "0"));
  return new Date(`${dateKey}T${hh}:${mm}:00+07:00`);
}

/**
 * Compute server-authoritative timeliness status, lateMinutes, and lateDays.
 */
export function calculateTimeliness(params: {
  scheduleDate: Date;
  scheduleTime: string | null;
  timingMode: TimingMode;
  graceMinutes: number;
  referenceTime: Date;
}): TimelinessResult {
  const { scheduleDate, scheduleTime, timingMode, graceMinutes, referenceTime } =
    params;

  if (timingMode === TimingMode.FLEXIBLE) {
    return {
      timelinessStatus: TimelinessStatus.NOT_APPLICABLE,
      lateMinutes: 0,
      lateDays: 0,
    };
  }

  const scheduleDateKey = getJakartaDateKey(scheduleDate);

  if (timingMode === TimingMode.DEADLINE_DATE || !scheduleTime) {
    const endOfTargetDay = new Date(`${scheduleDateKey}T23:59:59+07:00`);
    if (referenceTime.getTime() <= endOfTargetDay.getTime()) {
      return {
        timelinessStatus: TimelinessStatus.ON_TIME,
        lateMinutes: 0,
        lateDays: 0,
      };
    }

    const refDayStart = startOfJakartaDayUtc(referenceTime).getTime();
    const schedDayStart = startOfJakartaDayUtc(scheduleDate).getTime();
    const lateDays = Math.max(
      1,
      Math.round((refDayStart - schedDayStart) / 86_400_000)
    );

    return {
      timelinessStatus: TimelinessStatus.LATE,
      lateMinutes: 0,
      lateDays,
    };
  }

  // SINGLE_CHECKIN, START_FINISH_AUTO, DEADLINE_TIME
  const targetTimestamp = buildJakartaTimestamp(scheduleDateKey, scheduleTime);
  const diffMs = referenceTime.getTime() - targetTimestamp.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMinutes <= 0) {
    return {
      timelinessStatus: TimelinessStatus.ON_TIME,
      lateMinutes: 0,
      lateDays: 0,
    };
  }

  if (diffMinutes <= Math.max(0, graceMinutes)) {
    return {
      timelinessStatus: TimelinessStatus.ON_TIME_GRACE,
      lateMinutes: diffMinutes,
      lateDays: 0,
    };
  }

  return {
    timelinessStatus: TimelinessStatus.LATE,
    lateMinutes: diffMinutes,
    lateDays: 0,
  };
}

export function hasMeaningfulReportContent(session: {
  photosCount: number;
  documentsCount: number;
  checklistPayload: unknown;
  metricValue: number | null;
  progressPercent: number | null;
  summaryNote: string | null;
  issueNote: string | null;
}): boolean {
  if (session.photosCount > 0 || session.documentsCount > 0) return true;
  if (session.metricValue != null) return true;
  if (session.progressPercent != null && session.progressPercent > 0) return true;
  if (session.summaryNote && session.summaryNote.trim().length > 0) return true;
  if (session.issueNote && session.issueNote.trim().length > 0) return true;

  if (Array.isArray(session.checklistPayload)) {
    const anyChecked = session.checklistPayload.some(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        "checked" in item &&
        Boolean((item as { checked?: unknown }).checked)
    );
    if (anyChecked) return true;
  }

  return false;
}

/**
 * Smart Auto-Close for START_FINISH_AUTO DRAFT sessions whose duration has elapsed:
 * - If meaningful content (photos/docs/checklist/metric/progress/notes) exists -> auto-complete (COMPLETED, isAutoClosed=true)
 * - If completely empty -> mark INCOMPLETE (isAutoClosed=true)
 */
export async function runSmartAutoClose(now: Date = new Date()): Promise<{
  autoCompleted: number;
  markedIncomplete: number;
}> {
  const draftSessions = await prisma.session.findMany({
    where: {
      status: SessionStatus.DRAFT,
      schedule: {
        program: {
          timingMode: TimingMode.START_FINISH_AUTO,
        },
      },
    },
    include: {
      schedule: {
        include: {
          program: {
            select: {
              id: true,
              periodId: true,
              scheduleTime: true,
              timingMode: true,
              graceMinutes: true,
              sessionDurationMinutes: true,
            },
          },
        },
      },
      _count: {
        select: {
          photos: true,
          documents: true,
        },
      },
    },
  });

  let autoCompleted = 0;
  let markedIncomplete = 0;

  for (const s of draftSessions) {
    const durationMin = s.schedule.program.sessionDurationMinutes ?? 120;
    const closeAtMs = s.startedAt.getTime() + durationMin * 60_000;
    if (now.getTime() < closeAtMs) {
      continue;
    }

    const hasContent = hasMeaningfulReportContent({
      photosCount: s._count.photos,
      documentsCount: s._count.documents,
      checklistPayload: s.checklistPayload,
      metricValue: s.metricValue,
      progressPercent: s.progressPercent,
      summaryNote: s.summaryNote,
      issueNote: s.issueNote,
    });

    const effectiveTime = await getEffectiveScheduleTime({
      programId: s.schedule.program.id,
      periodId: s.schedule.program.periodId,
      defaultScheduleTime: s.schedule.program.scheduleTime,
      scheduleDate: s.schedule.date,
    });

    // Timeliness is evaluated against startedAt for START_FINISH_AUTO
    const timeliness = calculateTimeliness({
      scheduleDate: s.schedule.date,
      scheduleTime: effectiveTime,
      timingMode: s.schedule.program.timingMode,
      graceMinutes: s.schedule.program.graceMinutes,
      referenceTime: s.startedAt,
    });

    await prisma.session.update({
      where: { id: s.id },
      data: {
        status: hasContent ? SessionStatus.COMPLETED : SessionStatus.INCOMPLETE,
        submittedAt: now,
        isAutoClosed: true,
        autoClosedAt: now,
        timelinessStatus: timeliness.timelinessStatus,
        lateMinutes: timeliness.lateMinutes,
        lateDays: timeliness.lateDays,
      },
    });

    if (hasContent) autoCompleted++;
    else markedIncomplete++;
  }

  return { autoCompleted, markedIncomplete };
}

export async function isMonthEvaluationLocked(
  periodId: string | null,
  scheduleDate: Date
): Promise<boolean> {
  if (!periodId) return false;
  const year = Number(formatInJakarta(scheduleDate, "yyyy"));
  const month = Number(formatInJakarta(scheduleDate, "M"));

  const cycle = await prisma.monthlyValidationCycle.findUnique({
    where: {
      periodId_year_month: { periodId, year, month },
    },
    select: { evaluationLockedAt: true },
  });

  return Boolean(cycle?.evaluationLockedAt);
}
