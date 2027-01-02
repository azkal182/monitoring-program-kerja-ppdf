import prisma from "@/lib/prisma";
import {
  MonthlyOverrideStatus,
  RpkApprovalStatus,
  ScheduleType,
} from "@/generated/prisma/enums";
import { getOperationalPeriod } from "@/server/period-context";

import {
  formatInJakarta,
  getJakartaDateKey,
  getJakartaDayIndex,
  startOfJakartaDayUtc,
} from "@/lib/timezone";

export async function generateSchedulesForDate(date: Date): Promise<number> {
  const operationalPeriod = await getOperationalPeriod();
  if (!operationalPeriod) {
    return 0;
  }

  const dayOfWeek = getJakartaDayIndex(date);
  const year = Number(formatInJakarta(date, "yyyy"));
  const month = Number(formatInJakarta(date, "M"));
  const dayOfMonth = Number(formatInJakarta(date, "d"));
  const dateKey = getJakartaDateKey(date);
  const dateUtc = startOfJakartaDayUtc(date);

  const [existingSchedules, cycle, programs] = await Promise.all([
    prisma.scheduleInstance.findMany({
      where: { date: dateUtc },
      select: { programId: true, slotTime: true },
    }),
    prisma.monthlyValidationCycle.findUnique({
      where: {
        periodId_year_month: {
          periodId: operationalPeriod.id,
          year,
          month,
        },
      },
      include: {
        overrides: true,
      },
    }),
    prisma.program.findMany({
      where: {
        isActive: true,
        rpkStatus: RpkApprovalStatus.APPROVED,
        periodId: operationalPeriod.id,
        division: { isActive: true },
      },
    }),
  ]);

  const existingKeys = new Set(
    existingSchedules.map(
      (schedule) => `${schedule.programId}::${schedule.slotTime ?? ""}`
    )
  );

  const overrideMap = new Map(
    (cycle?.overrides ?? []).map((ov) => [ov.programId, ov])
  );

  const createData: {
    programId: string;
    date: Date;
    slotLabel: string | null;
    slotTime: string;
  }[] = [];

  for (const program of programs) {
    const override = overrideMap.get(program.id);
    // Respect forward-only effectiveFrom for mid-month adjustments
    const overrideApplies =
      override &&
      (!override.effectiveFrom ||
        dateUtc.getTime() >= startOfJakartaDayUtc(override.effectiveFrom).getTime());

    // Skip paused programs for this month
    if (overrideApplies && override.status === MonthlyOverrideStatus.PAUSED) {
      continue;
    }

    const effectiveDays =
      overrideApplies &&
      override.status === MonthlyOverrideStatus.ADJUSTED &&
      override.overrideDays.length > 0
        ? override.overrideDays
        : program.scheduleDays;

    const effectiveMonthDays =
      overrideApplies &&
      override.status === MonthlyOverrideStatus.ADJUSTED &&
      override.overrideMonthDays.length > 0
        ? override.overrideMonthDays
        : program.scheduleMonthDays;

    const effectiveCustomDates =
      overrideApplies &&
      (override.status === MonthlyOverrideStatus.ADJUSTED ||
        override.status === MonthlyOverrideStatus.ADDED_INCIDENTAL) &&
      override.overrideCustomDates.length > 0
        ? override.overrideCustomDates
        : program.customDates;

    let shouldRun = false;
    switch (program.scheduleType) {
      case ScheduleType.DAILY:
      case ScheduleType.WEEKLY:
        shouldRun = effectiveDays.includes(dayOfWeek);
        break;
      case ScheduleType.MONTHLY:
        shouldRun = effectiveMonthDays.includes(dayOfMonth);
        break;
      case ScheduleType.CUSTOM:
      case ScheduleType.INCIDENTAL:
        shouldRun = effectiveCustomDates.some(
          (customDate) => getJakartaDateKey(customDate) === dateKey
        );
        break;
    }

    if (!shouldRun) continue;

    // Resolve multi-shift slots (fallback to single slot using scheduleTime or "")
    const rawSlots = Array.isArray(program.scheduleSlots)
      ? (program.scheduleSlots as Array<{ label?: string; time?: string }>).filter(
          (s) => s && typeof s.time === "string" && s.time.trim().length > 0
        )
      : [];

    const slotsToCreate =
      rawSlots.length > 0
        ? rawSlots.map((s) => ({
            label: s.label?.trim() || null,
            time: s.time!.trim(),
          }))
        : [
            {
              label: null,
              time: program.scheduleTime ?? "",
            },
          ];

    for (const slot of slotsToCreate) {
      const key = `${program.id}::${slot.time}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      createData.push({
        programId: program.id,
        date: dateUtc,
        slotLabel: slot.label,
        slotTime: slot.time,
      });
    }
  }

  if (createData.length === 0) {
    return 0;
  }

  const result = await prisma.scheduleInstance.createMany({
    data: createData,
    skipDuplicates: true,
  });

  if (result.count > 0) {
    console.log(`Created ${result.count} schedules for ${dateKey}`);
  }

  return result.count;
}

/**
 * Generate schedules for all remaining/active days of a specific month (respecting MonthlyProgramOverride),
 * and clean up future unstarted schedules for programs marked PAUSED.
 */
export async function syncSchedulesForMonth(params: {
  year: number;
  month: number;
  fromDay?: number;
}): Promise<{ created: number; removedPaused: number }> {
  const operationalPeriod = await getOperationalPeriod();
  if (!operationalPeriod) {
    return { created: 0, removedPaused: 0 };
  }

  const daysInMonth = new Date(Date.UTC(params.year, params.month, 0)).getUTCDate();
  const startDay = Math.max(1, Math.min(params.fromDay ?? 1, daysInMonth));

  const cycle = await prisma.monthlyValidationCycle.findUnique({
    where: {
      periodId_year_month: {
        periodId: operationalPeriod.id,
        year: params.year,
        month: params.month,
      },
    },
    include: { overrides: true },
  });

  let removedPaused = 0;
  if (cycle) {
    const pausedOverrides = cycle.overrides.filter(
      (ov) => ov.status === MonthlyOverrideStatus.PAUSED
    );
    const monthEndUtc = new Date(
      Date.UTC(params.year, params.month - 1, daysInMonth, 23, 59, 59)
    );

    for (const ov of pausedOverrides) {
      const effectiveStartUtc = ov.effectiveFrom
        ? startOfJakartaDayUtc(ov.effectiveFrom)
        : new Date(Date.UTC(params.year, params.month - 1, startDay));

      // Only delete schedules that have NO sessions yet (never destroy historical reports)
      const deleted = await prisma.scheduleInstance.deleteMany({
        where: {
          programId: ov.programId,
          date: {
            gte: effectiveStartUtc,
            lte: monthEndUtc,
          },
          sessions: { none: {} },
        },
      });
      removedPaused += deleted.count;
    }
  }

  let created = 0;
  for (let day = startDay; day <= daysInMonth; day++) {
    // Use midday Jakarta (05:00 UTC) so Jakarta date key is unambiguous
    const targetDate = new Date(Date.UTC(params.year, params.month - 1, day, 5, 0, 0));
    created += await generateSchedulesForDate(targetDate);
  }

  return { created, removedPaused };
}

export async function getTodaySchedules(divisionId?: string) {
  const operationalPeriod = await getOperationalPeriod();
  if (!operationalPeriod) {
    return [];
  }

  const todayUtc = startOfJakartaDayUtc();

  return prisma.scheduleInstance.findMany({
    where: {
      date: todayUtc,
      program: {
        periodId: operationalPeriod.id,
        division: { isActive: true },
        ...(divisionId && { divisionId }),
      },
    },
    include: {
      program: {
        include: { division: true },
      },
      sessions: {
        include: {
          user: { select: { id: true, name: true } },
          photos: true,
          documents: true,
        },
      },
    },
    orderBy: { program: { scheduleTime: "asc" } },
  });
}

export async function getSchedulesForDate(
  date: Date | string,
  divisionId?: string
) {
  const operationalPeriod = await getOperationalPeriod();
  if (!operationalPeriod) {
    return [];
  }

  const dateUtc = startOfJakartaDayUtc(date);

  return prisma.scheduleInstance.findMany({
    where: {
      date: dateUtc,
      program: {
        periodId: operationalPeriod.id,
        division: { isActive: true },
        ...(divisionId && { divisionId }),
      },
    },
    include: {
      program: {
        include: { division: true },
      },
      sessions: {
        include: {
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { program: { scheduleTime: "asc" } },
  });
}
