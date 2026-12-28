import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { updatePeriodSchema } from "@/lib/validations/management";
import {
  assertPeriodNotRatified,
  getPeriodStructureWithConflicts,
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const isAdmin = authResult.user.role === Role.ADMIN;

    let scopeCabinetId: string | undefined;
    if (!isAdmin) {
      if (authResult.user.divisionId) {
        const ownCabinet = await prisma.periodCabinet.findFirst({
          where: {
            periodId: id,
            divisionId: authResult.user.divisionId,
          },
          select: { id: true },
        });
        scopeCabinetId = ownCabinet?.id ?? "__none__";
      } else {
        scopeCabinetId = "__none__";
      }
    }

    const detail = await getPeriodStructureWithConflicts(id, {
      scopeCabinetId,
    });

    if (!detail) {
      return NextResponse.json(
        { error: "Periode tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json(detail);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengambil detail periode kepengurusan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const parsed = updatePeriodSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const existing = await prisma.managementPeriod.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }

    if (parsed.data.isSubmissionLocked === false) {
      assertPeriodNotRatified(existing);
    }

    if (parsed.data.name && parsed.data.name !== existing.name) {
      const duplicate = await prisma.managementPeriod.findUnique({
        where: { name: parsed.data.name },
      });
      if (duplicate) {
        throw new ManagementError("Nama periode sudah digunakan", 400);
      }
    }

    const updated = await prisma.managementPeriod.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.description !== undefined && {
          description: parsed.data.description,
        }),
        ...(parsed.data.isSubmissionLocked !== undefined && {
          isSubmissionLocked: parsed.data.isSubmissionLocked,
        }),
      },
    });

    emitManagementEvent({
      type: "period_updated",
      periodId: id,
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memperbarui periode kepengurusan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
