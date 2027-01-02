import {
  ManagementPeriodStatus,
  RpkApprovalStatus,
  ScheduleType,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";

export interface RpkCabinetSummary {
  cabinetId: string;
  divisionId: string;
  name: string;
  headName: string | null;
  total: number;
  approved: number;
  pending: number;
  revisionNeeded: number;
  rejected: number;
  meetsMinimum: boolean;
  byCategory: Record<ScheduleType, number>;
}

export async function getRpkWorkspaceData(periodId?: string | null) {
  const periods = await prisma.managementPeriod.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      status: true,
      isActive: true,
      isRatified: true,
      isRpkSubmissionLocked: true,
      isRpkRatified: true,
      rpkRatifiedAt: true,
      rpkRatificationNote: true,
      rpkRatifiedBy: { select: { id: true, name: true } },
    },
  });

  if (periods.length === 0) {
    return {
      periods: [],
      period: null,
      cabinets: [] as RpkCabinetSummary[],
      programs: [],
      summary: {
        totalCabinets: 0,
        cabinetsReady: 0,
        totalPrograms: 0,
        approvedCount: 0,
        pendingCount: 0,
        revisionCount: 0,
        rejectedCount: 0,
        canRatify: false,
        blockers: ["Belum ada periode kepengurusan."],
      },
    };
  }

  const selectedPeriod =
    (periodId ? periods.find((p) => p.id === periodId) : null) ??
    periods.find((p) => p.status === ManagementPeriodStatus.PLANNING) ??
    periods.find((p) => p.isActive) ??
    periods[0];

  const [cabinetsRaw, programsRaw] = await Promise.all([
    prisma.periodCabinet.findMany({
      where: { periodId: selectedPeriod.id },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: {
        id: true,
        divisionId: true,
        name: true,
        headName: true,
      },
    }),
    prisma.program.findMany({
      where: { periodId: selectedPeriod.id },
      orderBy: [{ createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        description: true,
        mechanism: true,
        targetOutcome: true,
        scheduleType: true,
        scheduleDays: true,
        scheduleMonthDays: true,
        customDates: true,
        scheduleTime: true,
        scheduleSlots: true,
        requirementType: true,
        minUploads: true,
        reportingMethod: true,
        reportingConfigured: true,
        timingMode: true,
        graceMinutes: true,
        sessionDurationMinutes: true,
        requireLiveCamera: true,
        checklistItems: true,
        targetMetricValue: true,
        targetMetricUnit: true,
        rpkStatus: true,
        rpkReviewNote: true,
        rpkDecidedAt: true,
        isActive: true,
        divisionId: true,
        division: { select: { id: true, name: true } },
        rpkSubmittedBy: { select: { id: true, name: true } },
        rpkDecidedBy: { select: { id: true, name: true } },
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const cabinetMap = new Map<string, RpkCabinetSummary>();
  for (const cab of cabinetsRaw) {
    cabinetMap.set(cab.divisionId, {
      cabinetId: cab.id,
      divisionId: cab.divisionId,
      name: cab.name,
      headName: cab.headName,
      total: 0,
      approved: 0,
      pending: 0,
      revisionNeeded: 0,
      rejected: 0,
      meetsMinimum: false,
      byCategory: {
        DAILY: 0,
        WEEKLY: 0,
        MONTHLY: 0,
        INCIDENTAL: 0,
        CUSTOM: 0,
      },
    });
  }

  let approvedCount = 0;
  let pendingCount = 0;
  let revisionCount = 0;
  let rejectedCount = 0;

  for (const prog of programsRaw) {
    if (prog.rpkStatus === RpkApprovalStatus.APPROVED) approvedCount++;
    else if (prog.rpkStatus === RpkApprovalStatus.PENDING) pendingCount++;
    else if (prog.rpkStatus === RpkApprovalStatus.REVISION_NEEDED)
      revisionCount++;
    else if (prog.rpkStatus === RpkApprovalStatus.REJECTED) rejectedCount++;

    const cab = cabinetMap.get(prog.divisionId);
    if (cab) {
      cab.total++;
      cab.byCategory[prog.scheduleType] =
        (cab.byCategory[prog.scheduleType] ?? 0) + 1;
      if (prog.rpkStatus === RpkApprovalStatus.APPROVED) cab.approved++;
      else if (prog.rpkStatus === RpkApprovalStatus.PENDING) cab.pending++;
      else if (prog.rpkStatus === RpkApprovalStatus.REVISION_NEEDED)
        cab.revisionNeeded++;
      else if (prog.rpkStatus === RpkApprovalStatus.REJECTED) cab.rejected++;
    }
  }

  const cabinets = Array.from(cabinetMap.values()).map((c) => ({
    ...c,
    meetsMinimum: c.approved >= 1,
  }));

  const cabinetsWithoutApproved = cabinets.filter((c) => !c.meetsMinimum);
  const blockers: string[] = [];

  if (cabinets.length === 0) {
    blockers.push("Belum ada kabinet/divisi terdaftar pada periode ini.");
  }
  if (!selectedPeriod.isRatified) {
    blockers.push(
      "Hasil Konsolidasi Kepengurusan belum disahkan. Sahkan pengurus terlebih dahulu sebelum mengesahkan RPK."
    );
  }
  if (pendingCount > 0) {
    blockers.push(
      `Masih ada ${pendingCount} usulan program kerja berstatus Menunggu yang belum diputuskan.`
    );
  }
  if (revisionCount > 0) {
    blockers.push(
      `Masih ada ${revisionCount} usulan program kerja berstatus Perlu Revisi yang belum diselesaikan.`
    );
  }
  if (cabinetsWithoutApproved.length > 0) {
    const names = cabinetsWithoutApproved
      .slice(0, 5)
      .map((c) => c.name)
      .join(", ");
    const suffix =
      cabinetsWithoutApproved.length > 5
        ? ` (+${cabinetsWithoutApproved.length - 5} lainnya)`
        : "";
    blockers.push(
      `${cabinetsWithoutApproved.length} divisi belum memiliki minimal 1 program kerja disetujui: ${names}${suffix}.`
    );
  }

  return {
    periods,
    period: selectedPeriod,
    cabinets,
    programs: programsRaw,
    summary: {
      totalCabinets: cabinets.length,
      cabinetsReady: cabinets.length - cabinetsWithoutApproved.length,
      totalPrograms: programsRaw.length,
      approvedCount,
      pendingCount,
      revisionCount,
      rejectedCount,
      canRatify: blockers.length === 0 && approvedCount > 0,
      blockers,
    },
  };
}
