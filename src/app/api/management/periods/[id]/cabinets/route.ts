import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { createPeriodCabinetSchema } from "@/lib/validations/management";
import {
  assertPeriodNotRatified,
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id: periodId } = await params;
    const body = await request.json();
    const parsed = createPeriodCabinetSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const { divisionId, newDivision, name, hasMembers, memberQuota, order } =
      parsed.data;

    const cabinet = await prisma.$transaction(async (tx) => {
      const period = await tx.managementPeriod.findUnique({
        where: { id: periodId },
        select: {
          id: true,
          isRatified: true,
          _count: { select: { cabinets: true } },
        },
      });

      if (!period) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }
      assertPeriodNotRatified(period);

      let targetDivisionId = divisionId;
      let defaultName = name?.trim();

      if (newDivision) {
        const existingDivision = await tx.division.findUnique({
          where: { name: newDivision.name },
        });
        if (existingDivision) {
          throw new ManagementError(
            "Nama departemen/kabinet sudah terdaftar",
            400
          );
        }

        const createdDivision = await tx.division.create({
          data: {
            name: newDivision.name,
            description: newDivision.description || null,
            phoneNumber: newDivision.phoneNumber || null,
            defaultHasMembers: hasMembers,
          },
        });
        targetDivisionId = createdDivision.id;
        defaultName = defaultName || createdDivision.name;
      } else if (targetDivisionId) {
        const division = await tx.division.findUnique({
          where: { id: targetDivisionId },
        });
        if (!division) {
          throw new ManagementError("Departemen tidak ditemukan", 404);
        }
        defaultName = defaultName || division.name;
      }

      if (!targetDivisionId || !defaultName) {
        throw new ManagementError("Departemen kabinet wajib dipilih", 400);
      }

      const duplicateCabinet = await tx.periodCabinet.findUnique({
        where: {
          periodId_divisionId: {
            periodId,
            divisionId: targetDivisionId,
          },
        },
      });

      if (duplicateCabinet) {
        throw new ManagementError(
          "Departemen/kabinet tersebut sudah terdaftar pada periode ini",
          400
        );
      }

      return tx.periodCabinet.create({
        data: {
          periodId,
          divisionId: targetDivisionId,
          name: defaultName,
          hasMembers,
          memberQuota: hasMembers ? (memberQuota ?? null) : null,
          order: order ?? period._count.cabinets,
        },
        include: {
          division: { select: { id: true, name: true, isActive: true } },
        },
      });
    });

    return NextResponse.json(cabinet, { status: 201 });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menambahkan kabinet pada periode"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
