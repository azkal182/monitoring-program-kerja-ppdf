import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { rpkLockSchema } from "@/lib/validations/rpk";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const parsed = rpkLockSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const period = await prisma.managementPeriod.findUnique({
      where: { id },
      select: { id: true, isRpkRatified: true },
    });

    if (!period) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }
    if (period.isRpkRatified && !parsed.data.isRpkSubmissionLocked) {
      throw new ManagementError(
        "RPK sudah disahkan. Buka revisi RPK terlebih dahulu untuk membuka setoran.",
        400
      );
    }

    const updated = await prisma.managementPeriod.update({
      where: { id },
      data: { isRpkSubmissionLocked: parsed.data.isRpkSubmissionLocked },
      select: { id: true, isRpkSubmissionLocked: true },
    });

    emitManagementEvent({ type: "rpk_updated", periodId: id });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengubah status kunci setoran RPK"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
