import { NextRequest, NextResponse } from "next/server";
import { ManagementPeriodStatus, Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { createPeriodSchema } from "@/lib/validations/management";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";

export async function GET() {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const periods = await prisma.managementPeriod.findMany({
      include: {
        _count: {
          select: {
            cabinets: true,
            candidates: true,
            programs: true,
          },
        },
      },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    });

    const approvedCounts = await prisma.consolidationCandidate.groupBy({
      by: ["periodId"],
      where: { status: "APPROVED" },
      _count: { id: true },
    });

    const approvedMap = new Map(
      approvedCounts.map((item) => [item.periodId, item._count.id])
    );

    const payload = periods.map((period) => ({
      id: period.id,
      name: period.name,
      description: period.description,
      isActive: period.isActive,
      status: period.status,
      operationalStartedAt: period.operationalStartedAt,
      isSubmissionLocked: period.isSubmissionLocked,
      isRatified: period.isRatified,
      ratifiedAt: period.ratifiedAt,
      ratificationNote: period.ratificationNote,
      leader: period.leaderIdSantri
        ? {
            idSantri: period.leaderIdSantri,
            nis: period.leaderNis,
            nama: period.leaderName,
            alamat: period.leaderAddress,
          }
        : null,
      cabinetCount: period._count.cabinets,
      candidateCount: period._count.candidates,
      programCount: period._count.programs,
      approvedMemberCount: approvedMap.get(period.id) ?? 0,
      createdAt: period.createdAt,
      updatedAt: period.updatedAt,
    }));

    return NextResponse.json(payload);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengambil daftar periode kepengurusan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const body = await request.json();
    const parsed = createPeriodSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { name, description, copyCabinetsFromActive, cabinets } = parsed.data;

    const created = await prisma.$transaction(async (tx) => {
      const existingName = await tx.managementPeriod.findUnique({
        where: { name },
      });
      if (existingName) {
        throw new ManagementError("Nama periode sudah digunakan", 400);
      }

      const existingPreparing = await tx.managementPeriod.findFirst({
        where: {
          status: {
            in: [
              ManagementPeriodStatus.CONSOLIDATION,
              ManagementPeriodStatus.PLANNING,
            ],
          },
        },
        select: { id: true, name: true, status: true },
      });
      if (existingPreparing) {
        throw new ManagementError(
          `Periode "${existingPreparing.name}" masih dalam tahap persiapan (${
            existingPreparing.status === ManagementPeriodStatus.CONSOLIDATION
              ? "Konsolidasi"
              : "Raker / Program Kerja"
          }). Selesaikan hingga Mulai Operasional terlebih dahulu sebelum membuat periode baru.`,
          409
        );
      }

      let cabinetRows: {
        divisionId: string;
        name: string;
        hasMembers: boolean;
        memberQuota?: number | null;
        order: number;
      }[] = [];

      if (cabinets && cabinets.length > 0) {
        const divisionIds = cabinets.map((c) => c.divisionId);
        const divisions = await tx.division.findMany({
          where: { id: { in: divisionIds }, isActive: true },
          select: { id: true, name: true },
        });
        const divisionMap = new Map(divisions.map((d) => [d.id, d.name]));

        cabinetRows = cabinets
          .filter((c) => divisionMap.has(c.divisionId))
          .map((c, index) => ({
            divisionId: c.divisionId,
            name: c.name?.trim() || divisionMap.get(c.divisionId)!,
            hasMembers: c.hasMembers,
            memberQuota: c.hasMembers ? (c.memberQuota ?? null) : null,
            order: index,
          }));
      } else if (copyCabinetsFromActive) {
        const sourcePeriod = await tx.managementPeriod.findFirst({
          where: {
            status: {
              in: [
                ManagementPeriodStatus.OPERATIONAL,
                ManagementPeriodStatus.ARCHIVED,
              ],
            },
          },
          include: {
            cabinets: {
              include: { division: { select: { id: true, name: true, isActive: true } } },
              orderBy: [{ order: "asc" }, { name: "asc" }],
            },
          },
          orderBy: [{ operationalStartedAt: "desc" }, { createdAt: "desc" }],
        });

        if (sourcePeriod && sourcePeriod.cabinets.length > 0) {
          cabinetRows = sourcePeriod.cabinets
            .filter((c) => c.division.isActive)
            .map((c, index) => ({
              divisionId: c.divisionId,
              name: c.division.name,
              hasMembers: c.hasMembers,
              memberQuota: c.hasMembers ? c.memberQuota : null,
              order: index,
            }));
        } else {
          const activeDivisions = await tx.division.findMany({
            where: { isActive: true },
            orderBy: { name: "asc" },
          });
          cabinetRows = activeDivisions.map((d, index) => ({
            divisionId: d.id,
            name: d.name,
            hasMembers: d.defaultHasMembers,
            memberQuota: null,
            order: index,
          }));
        }
      }

      // Create new period in CONSOLIDATION status without interrupting any currently OPERATIONAL period
      return tx.managementPeriod.create({
        data: {
          name,
          description: description || null,
          isActive: true,
          status: ManagementPeriodStatus.CONSOLIDATION,
          ...(cabinetRows.length > 0
            ? {
                cabinets: {
                  create: cabinetRows,
                },
              }
            : {}),
        },
        include: {
          cabinets: {
            orderBy: [{ order: "asc" }, { name: "asc" }],
          },
        },
      });
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal membuat periode kepengurusan baru"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
