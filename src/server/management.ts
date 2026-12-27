import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Prisma,
  Role,
} from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { getExternalStudentById, SidafaApiError } from "@/server/sidafa";

export async function requireManagementRole(
  allowedRoles: Role[] = [Role.ADMIN, Role.KOORDINATOR]
) {
  const session = await auth();
  if (!session?.user) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(session.user.role)) {
    return {
      error: NextResponse.json(
        { error: "Anda tidak memiliki akses ke fitur kepengurusan ini" },
        { status: 403 }
      ),
    };
  }
  return { user: session.user };
}

export class ManagementError extends Error {
  statusCode: number;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ManagementError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function assertPeriodNotRatified(period: {
  isRatified: boolean;
  name?: string;
}) {
  if (period.isRatified) {
    throw new ManagementError(
      "Hasil rapat konsolidasi pada periode ini sudah disahkan dan terkunci. Gunakan tombol Buka Revisi Pengesahan jika perlu melakukan perubahan.",
      409,
      { conflictType: "PERIOD_RATIFIED" }
    );
  }
}

type TxClient = Prisma.TransactionClient;

export async function assertStudentAvailableForPosition(
  tx: TxClient,
  periodId: string,
  idSantri: string,
  options?: {
    ignoreLeader?: boolean;
    ignoreCabinetHeadId?: string;
    ignoreApprovedMember?: boolean;
  }
) {
  const period = await tx.managementPeriod.findUnique({
    where: { id: periodId },
    select: {
      id: true,
      leaderIdSantri: true,
      cabinets: {
        select: {
          id: true,
          name: true,
          headIdSantri: true,
        },
      },
    },
  });

  if (!period) {
    throw new ManagementError("Periode tidak ditemukan", 404);
  }

  if (!options?.ignoreLeader && period.leaderIdSantri === idSantri) {
    throw new ManagementError(
      "Santri ini sudah menjabat sebagai Ketua Pondok pada periode ini dan tidak boleh merangkap.",
      409,
      { conflictType: "KETUA_PONDOK" }
    );
  }

  const headCabinet = period.cabinets.find(
    (cabinet) =>
      cabinet.headIdSantri === idSantri &&
      cabinet.id !== options?.ignoreCabinetHeadId
  );

  if (headCabinet) {
    throw new ManagementError(
      `Santri ini sudah menjabat sebagai Ketua ${headCabinet.name} pada periode ini dan tidak boleh merangkap.`,
      409,
      {
        conflictType: "KETUA_KABINET",
        cabinetId: headCabinet.id,
        cabinetName: headCabinet.name,
      }
    );
  }

  if (!options?.ignoreApprovedMember) {
    const existingApproved = await tx.consolidationCandidate.findFirst({
      where: {
        periodId,
        idSantri,
        status: CandidateStatus.APPROVED,
      },
      select: {
        id: true,
        cabinetId: true,
        cabinet: { select: { name: true } },
      },
    });

    if (existingApproved) {
      throw new ManagementError(
        `Santri ini sudah ditetapkan sebagai anggota ${existingApproved.cabinet.name} pada periode ini.`,
        409,
        {
          conflictType: "APPROVED_MEMBER",
          candidateId: existingApproved.id,
          cabinetId: existingApproved.cabinetId,
          cabinetName: existingApproved.cabinet.name,
        }
      );
    }
  }
}

export async function rejectPendingProposalsForAppointedLeader(
  tx: TxClient,
  periodId: string,
  idSantri: string,
  reason: string,
  decidedById?: string
) {
  await tx.consolidationCandidate.updateMany({
    where: {
      periodId,
      idSantri,
      status: CandidateStatus.PENDING,
    },
    data: {
      status: CandidateStatus.REJECTED,
      decisionReason: reason,
      decidedAt: new Date(),
      decidedById: decidedById ?? null,
    },
  });
}

export async function resolveSidafaStudent(idSantri: string) {
  try {
    const student = await getExternalStudentById(idSantri);
    if (student.boyong) {
      throw new ManagementError(
        `Santri ${student.nama} sudah berstatus boyong dan tidak dapat dipilih sebagai pengurus.`,
        400
      );
    }
    if (student.status !== "aktif") {
      throw new ManagementError(
        `Santri ${student.nama} berstatus nonaktif di SIDAFA dan tidak dapat dipilih sebagai pengurus.`,
        400
      );
    }
    return student;
  } catch (error) {
    if (error instanceof SidafaApiError) {
      throw new ManagementError(error.message, error.statusCode);
    }
    throw error;
  }
}

export async function openOfficerTenure(
  tx: TxClient,
  params: {
    periodId: string;
    positionType: OfficerPositionType;
    cabinetId?: string | null;
    cabinetName?: string | null;
    student: {
      idSantri: string;
      nis: string;
      nama: string;
      alamat: string;
    };
    entrySource: OfficerEntrySource;
    entryNote?: string | null;
    createdById?: string | null;
  }
) {
  const existing = await tx.periodOfficerHistory.findFirst({
    where: {
      periodId: params.periodId,
      positionType: params.positionType,
      cabinetId: params.cabinetId ?? null,
      idSantri: params.student.idSantri,
      isActive: true,
    },
    select: { id: true },
  });

  if (existing) {
    return existing;
  }

  return tx.periodOfficerHistory.create({
    data: {
      periodId: params.periodId,
      positionType: params.positionType,
      cabinetId: params.cabinetId ?? null,
      cabinetName: params.cabinetName ?? null,
      idSantri: params.student.idSantri,
      nis: params.student.nis,
      nama: params.student.nama,
      alamat: params.student.alamat,
      isActive: true,
      entrySource: params.entrySource,
      entryNote: params.entryNote ?? null,
      createdById: params.createdById ?? null,
    },
  });
}

export async function closeOfficerTenure(
  tx: TxClient,
  params: {
    periodId: string;
    positionType: OfficerPositionType;
    cabinetId?: string | null;
    idSantri?: string;
    exitReason: string;
    endedById?: string | null;
    deleteDraft?: boolean;
  }
) {
  const where: Prisma.PeriodOfficerHistoryWhereInput = {
    periodId: params.periodId,
    positionType: params.positionType,
    isActive: true,
    ...(params.cabinetId !== undefined && { cabinetId: params.cabinetId }),
    ...(params.idSantri && { idSantri: params.idSantri }),
  };

  if (params.deleteDraft) {
    await tx.periodOfficerHistory.deleteMany({ where });
    return;
  }

  await tx.periodOfficerHistory.updateMany({
    where,
    data: {
      isActive: false,
      endedAt: new Date(),
      exitReason: params.exitReason,
      endedById: params.endedById ?? null,
    },
  });
}

export async function backfillActiveTenuresForPeriod(
  tx: TxClient,
  periodId: string,
  actorId?: string | null
) {
  const period = await tx.managementPeriod.findUnique({
    where: { id: periodId },
    include: {
      cabinets: {
        select: {
          id: true,
          name: true,
          headIdSantri: true,
          headNis: true,
          headName: true,
          headAddress: true,
        },
      },
      candidates: {
        where: { status: CandidateStatus.APPROVED },
        include: {
          cabinet: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!period) return;

  if (period.leaderIdSantri && period.leaderName) {
    await openOfficerTenure(tx, {
      periodId,
      positionType: OfficerPositionType.KETUA_PONDOK,
      student: {
        idSantri: period.leaderIdSantri,
        nis: period.leaderNis ?? "",
        nama: period.leaderName,
        alamat: period.leaderAddress ?? "",
      },
      entrySource: OfficerEntrySource.PENETAPAN_AWAL,
      createdById: actorId,
    });
  }

  for (const cabinet of period.cabinets) {
    if (cabinet.headIdSantri && cabinet.headName) {
      await openOfficerTenure(tx, {
        periodId,
        positionType: OfficerPositionType.KETUA_KABINET,
        cabinetId: cabinet.id,
        cabinetName: cabinet.name,
        student: {
          idSantri: cabinet.headIdSantri,
          nis: cabinet.headNis ?? "",
          nama: cabinet.headName,
          alamat: cabinet.headAddress ?? "",
        },
        entrySource: OfficerEntrySource.PENETAPAN_AWAL,
        createdById: actorId,
      });
    }
  }

  for (const member of period.candidates) {
    await openOfficerTenure(tx, {
      periodId,
      positionType: OfficerPositionType.ANGGOTA,
      cabinetId: member.cabinet.id,
      cabinetName: member.cabinet.name,
      student: {
        idSantri: member.idSantri,
        nis: member.nis,
        nama: member.nama,
        alamat: member.alamat,
      },
      entrySource: OfficerEntrySource.KONSOLIDASI,
      entryNote: member.proposalNote ?? member.decisionReason,
      createdById: actorId,
    });
  }
}

export async function getPeriodStructureWithConflicts(
  periodId: string,
  options?: {
    scopeCabinetId?: string;
  }
) {
  const period = await prisma.managementPeriod.findUnique({
    where: { id: periodId },
    include: {
      _count: {
        select: {
          programs: true,
        },
      },
      ratifiedBy: {
        select: {
          id: true,
          name: true,
          username: true,
        },
      },
      cabinets: {
        include: {
          division: {
            select: {
              id: true,
              name: true,
              isActive: true,
            },
          },
        },
        orderBy: [{ order: "asc" }, { name: "asc" }],
      },
      candidates: {
        include: {
          cabinet: {
            select: {
              id: true,
              name: true,
              divisionId: true,
            },
          },
          submittedBy: {
            select: {
              id: true,
              name: true,
              username: true,
              role: true,
            },
          },
          decidedBy: {
            select: {
              id: true,
              name: true,
              username: true,
            },
          },
        },
        orderBy: [{ createdAt: "asc" }, { nama: "asc" }],
      },
      officerHistory: {
        include: {
          createdBy: { select: { id: true, name: true } },
          endedBy: { select: { id: true, name: true } },
        },
        orderBy: [{ isActive: "desc" }, { startedAt: "desc" }],
      },
    },
  });

  if (!period) {
    return null;
  }

  // Group all candidates in this period by idSantri to detect multiple proposals
  const proposalsByStudent = new Map<string, typeof period.candidates>();
  for (const candidate of period.candidates) {
    const list = proposalsByStudent.get(candidate.idSantri) ?? [];
    list.push(candidate);
    proposalsByStudent.set(candidate.idSantri, list);
  }

  const enrichedCandidates = period.candidates.map((candidate) => {
    const allForStudent = proposalsByStudent.get(candidate.idSantri) ?? [];
    const otherProposals = allForStudent
      .filter((item) => item.id !== candidate.id)
      .map((item) => ({
        candidateId: item.id,
        cabinetId: item.cabinetId,
        cabinetName: item.cabinet.name,
        status: item.status,
        proposalNote: item.proposalNote,
        decisionReason: item.decisionReason,
      }));

    const approvedElsewhere =
      otherProposals.find((item) => item.status === CandidateStatus.APPROVED) ??
      null;

    const hasPendingElsewhere = otherProposals.some(
      (item) => item.status === CandidateStatus.PENDING
    );

    return {
      ...candidate,
      conflictInfo: {
        isMultipleProposal: otherProposals.length > 0,
        proposalCount: allForStudent.length,
        hasActiveConflict:
          candidate.status === CandidateStatus.PENDING &&
          (approvedElsewhere !== null || hasPendingElsewhere),
        approvedElsewhere,
        otherProposals,
      },
    };
  });

  // Stats per cabinet (always computed across period)
  const cabinetStatsMap = new Map<
    string,
    {
      approvedCount: number;
      pendingCount: number;
      rejectedCount: number;
      multipleProposalCount: number;
      activeConflictCount: number;
    }
  >();

  for (const cabinet of period.cabinets) {
    cabinetStatsMap.set(cabinet.id, {
      approvedCount: 0,
      pendingCount: 0,
      rejectedCount: 0,
      multipleProposalCount: 0,
      activeConflictCount: 0,
    });
  }

  for (const candidate of enrichedCandidates) {
    const stat = cabinetStatsMap.get(candidate.cabinetId);
    if (!stat) continue;

    if (candidate.status === CandidateStatus.APPROVED) stat.approvedCount++;
    else if (candidate.status === CandidateStatus.PENDING) stat.pendingCount++;
    else if (candidate.status === CandidateStatus.REJECTED) stat.rejectedCount++;

    if (candidate.conflictInfo.isMultipleProposal) {
      stat.multipleProposalCount++;
    }
    if (candidate.conflictInfo.hasActiveConflict) {
      stat.activeConflictCount++;
    }
  }

  const visibleCandidates = options?.scopeCabinetId
    ? enrichedCandidates.filter((c) => c.cabinetId === options.scopeCabinetId)
    : enrichedCandidates;

  const cabinetsWithMembersAndStats = period.cabinets.map((cabinet) => {
    const stats = cabinetStatsMap.get(cabinet.id)!;
    const approvedMembers = enrichedCandidates.filter(
      (c) =>
        c.cabinetId === cabinet.id && c.status === CandidateStatus.APPROVED
    );
    return {
      ...cabinet,
      stats,
      members: approvedMembers,
    };
  });

  const uniqueStudentIds = new Set(period.candidates.map((c) => c.idSantri));
  const multipleProposalStudentIds = new Set(
    Array.from(proposalsByStudent.entries())
      .filter(([, list]) => list.length > 1)
      .map(([studentId]) => studentId)
  );

  const cabinetsWithPending = cabinetsWithMembersAndStats
    .filter((c) => c.hasMembers && c.stats.pendingCount > 0)
    .map((c) => ({
      cabinetId: c.id,
      cabinetName: c.name,
      pendingCount: c.stats.pendingCount,
    }));

  const cabinetsWithoutHead = cabinetsWithMembersAndStats
    .filter((c) => !c.headIdSantri)
    .map((c) => ({
      cabinetId: c.id,
      cabinetName: c.name,
    }));

  const emptyMemberCabinets = cabinetsWithMembersAndStats
    .filter((c) => c.hasMembers && c.stats.approvedCount === 0)
    .map((c) => ({
      cabinetId: c.id,
      cabinetName: c.name,
    }));

  const blockers: string[] = [];
  if (period.cabinets.length === 0) {
    blockers.push("Belum ada kabinet yang terdaftar pada periode ini.");
  }
  if (cabinetsWithPending.length > 0) {
    const totalPending = cabinetsWithPending.reduce(
      (sum, c) => sum + c.pendingCount,
      0
    );
    blockers.push(
      `Masih ada ${totalPending} kandidat berstatus Menunggu yang belum diputuskan (${cabinetsWithPending
        .map((c) => `${c.cabinetName}: ${c.pendingCount}`)
        .join(", ")}).`
    );
  }

  const warnings: string[] = [];
  if (!period.leaderIdSantri) {
    warnings.push("Ketua Pondok belum ditetapkan pada periode ini.");
  }
  if (cabinetsWithoutHead.length > 0) {
    warnings.push(
      `${cabinetsWithoutHead.length} kabinet belum memiliki Ketua Kabinet (${cabinetsWithoutHead
        .map((c) => c.cabinetName)
        .join(", ")}).`
    );
  }
  if (emptyMemberCabinets.length > 0) {
    warnings.push(
      `${emptyMemberCabinets.length} kabinet beranggota belum memiliki anggota yang disetujui (${emptyMemberCabinets
        .map((c) => c.cabinetName)
        .join(", ")}).`
    );
  }

  return {
    id: period.id,
    name: period.name,
    description: period.description,
    isActive: period.isActive,
    status: period.status,
    operationalStartedAt: period.operationalStartedAt,
    isSubmissionLocked: period.isSubmissionLocked,
    isRatified: period.isRatified,
    ratifiedAt: period.ratifiedAt,
    ratifiedBy: period.ratifiedBy,
    ratificationNote: period.ratificationNote,
    programCount: period._count.programs,
    leader: period.leaderIdSantri
      ? {
          idSantri: period.leaderIdSantri,
          nis: period.leaderNis,
          nama: period.leaderName,
          alamat: period.leaderAddress,
          sidafaStatus: period.leaderSidafaStatus,
          boyong: period.leaderBoyong,
        }
      : null,
    createdAt: period.createdAt,
    updatedAt: period.updatedAt,
    cabinets: cabinetsWithMembersAndStats,
    candidates: visibleCandidates,
    officerHistory: period.officerHistory,
    summary: {
      totalCabinets: period.cabinets.length,
      cabinetsWithMembers: period.cabinets.filter((c) => c.hasMembers).length,
      totalUniqueCandidates: uniqueStudentIds.size,
      totalMultipleProposalStudents: multipleProposalStudentIds.size,
      totalApprovedMembers: enrichedCandidates.filter(
        (c) => c.status === CandidateStatus.APPROVED
      ).length,
      totalPendingProposals: enrichedCandidates.filter(
        (c) => c.status === CandidateStatus.PENDING
      ).length,
    },
    ratificationCheck: {
      canRatify: blockers.length === 0,
      blockers,
      warnings,
      cabinetsWithPending,
      cabinetsWithoutHead,
      emptyMemberCabinets,
    },
  };
}

export function handleManagementError(error: unknown, fallbackMessage: string) {
  if (error instanceof ManagementError) {
    return {
      body: {
        error: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
      status: error.statusCode,
    };
  }
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return {
      body: {
        error:
          "Data bentrok dengan data yang sudah ada (kemungkinan terjadi perubahan bersamaan). Silakan muat ulang dan coba lagi.",
        details: { conflictType: "UNIQUE_CONSTRAINT" },
      },
      status: 409,
    };
  }
  console.error(fallbackMessage, error);
  return {
    body: { error: fallbackMessage },
    status: 500,
  };
}
