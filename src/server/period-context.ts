import { NextResponse } from "next/server";
import { ManagementPeriodStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";

export interface PeriodBrief {
  id: string;
  name: string;
  status: ManagementPeriodStatus;
  isRatified: boolean;
  isSubmissionLocked: boolean;
  operationalStartedAt: Date | null;
  cabinetDivisionIds: string[];
}

export interface SystemPeriodState {
  operationalPeriod: PeriodBrief | null;
  preparingPeriod: PeriodBrief | null;
  hasOperational: boolean;
  canManagePrograms: boolean;
  programEditablePeriods: PeriodBrief[];
  stage: "OPERATIONAL" | "PLANNING_ONLY" | "CONSOLIDATION_ONLY" | "NO_PERIOD";
  lockTitle: string;
  lockReason: string;
  programLockTitle: string;
  programLockReason: string;
}

export async function getSystemPeriodState(): Promise<SystemPeriodState> {
  const periods = await prisma.managementPeriod.findMany({
    where: {
      status: {
        in: [
          ManagementPeriodStatus.OPERATIONAL,
          ManagementPeriodStatus.PLANNING,
          ManagementPeriodStatus.CONSOLIDATION,
        ],
      },
    },
    select: {
      id: true,
      name: true,
      status: true,
      isRatified: true,
      isSubmissionLocked: true,
      operationalStartedAt: true,
      cabinets: {
        select: { divisionId: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const toBrief = (p: (typeof periods)[number]): PeriodBrief => ({
    id: p.id,
    name: p.name,
    status: p.status,
    isRatified: p.isRatified,
    isSubmissionLocked: p.isSubmissionLocked,
    operationalStartedAt: p.operationalStartedAt,
    cabinetDivisionIds: p.cabinets.map((c) => c.divisionId),
  });

  const opRaw = periods.find(
    (p) => p.status === ManagementPeriodStatus.OPERATIONAL
  );
  const prepRaw = periods.find(
    (p) =>
      p.status === ManagementPeriodStatus.PLANNING ||
      p.status === ManagementPeriodStatus.CONSOLIDATION
  );

  const operationalPeriod = opRaw ? toBrief(opRaw) : null;
  const preparingPeriod = prepRaw ? toBrief(prepRaw) : null;

  const programEditablePeriods: PeriodBrief[] = [];
  if (operationalPeriod) programEditablePeriods.push(operationalPeriod);
  if (
    preparingPeriod &&
    preparingPeriod.status === ManagementPeriodStatus.PLANNING
  ) {
    programEditablePeriods.push(preparingPeriod);
  }

  let stage: SystemPeriodState["stage"] = "NO_PERIOD";
  let lockTitle = "Operasional Belum Aktif";
  let lockReason =
    "Belum ada periode kepengurusan aktif. Admin perlu membuat periode baru, menyelesaikan rapat konsolidasi, menyusun program kerja, lalu mengaktifkan operasional.";
  let programLockTitle = "Program Kerja Belum Dibuka";
  let programLockReason =
    "Belum ada periode kepengurusan yang disahkan. Pengisian program kerja dibuka setelah hasil rapat konsolidasi pengurus disahkan.";

  if (operationalPeriod) {
    stage = "OPERATIONAL";
    lockTitle = "";
    lockReason = "";
    programLockTitle = "";
    programLockReason = "";
  } else if (preparingPeriod?.status === ManagementPeriodStatus.PLANNING) {
    stage = "PLANNING_ONLY";
    lockTitle = "Masa Penyusunan Program Kerja (Raker)";
    lockReason = `Kepengurusan "${preparingPeriod.name}" sudah disahkan dan sedang berada pada tahap Rapat Rencana Program Kerja (Raker). Jadwal, pelaporan, dan monitoring akan aktif setelah seluruh program kerja selesai disusun dan Admin menekan tombol "Mulai Operasional".`;
    programLockTitle = "";
    programLockReason = "";
  } else if (preparingPeriod?.status === ManagementPeriodStatus.CONSOLIDATION) {
    stage = "CONSOLIDATION_ONLY";
    lockTitle = "Menunggu Pengesahan Kepengurusan";
    lockReason = `Periode "${preparingPeriod.name}" masih dalam tahap Setoran Kandidat & Rapat Konsolidasi. Fitur operasional dan pelaporan akan aktif setelah kepengurusan disahkan, program kerja disusun, dan operasional dimulai.`;
    programLockTitle = "Program Kerja Menunggu Pengesahan Pengurus";
    programLockReason = `Periode "${preparingPeriod.name}" masih dalam tahap Konsolidasi. Pengisian program kerja akan dibuka otomatis setelah Admin mengesahkan hasil Rapat Konsolidasi.`;
  }

  return {
    operationalPeriod,
    preparingPeriod,
    hasOperational: Boolean(operationalPeriod),
    canManagePrograms: programEditablePeriods.length > 0,
    programEditablePeriods,
    stage,
    lockTitle,
    lockReason,
    programLockTitle,
    programLockReason,
  };
}

export async function getOperationalPeriod(): Promise<PeriodBrief | null> {
  const state = await getSystemPeriodState();
  return state.operationalPeriod;
}

export async function requireOperationalPeriod() {
  const state = await getSystemPeriodState();
  if (!state.operationalPeriod) {
    return {
      error: NextResponse.json(
        {
          error: state.lockReason,
          code: "OPERATIONAL_LOCKED",
          stage: state.stage,
        },
        { status: 423 }
      ),
    };
  }
  return { period: state.operationalPeriod, state };
}

export async function getKepengurusanTargetPeriod() {
  const state = await getSystemPeriodState();
  return state.preparingPeriod ?? state.operationalPeriod;
}
