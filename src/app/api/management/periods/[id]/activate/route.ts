import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;

    const activated = await prisma.$transaction(async (tx) => {
      const target = await tx.managementPeriod.findUnique({ where: { id } });
      if (!target) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }

      if (target.isActive) {
        return target;
      }

      await tx.managementPeriod.updateMany({
        where: { isActive: true },
        data: { isActive: false },
      });

      return tx.managementPeriod.update({
        where: { id },
        data: { isActive: true },
      });
    });

    return NextResponse.json(activated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengaktifkan periode kepengurusan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
