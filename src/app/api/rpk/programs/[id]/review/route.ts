import { NextRequest, NextResponse } from "next/server";
import { Role, RpkApprovalStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { rpkReviewSchema } from "@/lib/validations/rpk";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const parsed = rpkReviewSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data review tidak valid" },
        { status: 400 }
      );
    }

    const existing = await prisma.program.findUnique({
      where: { id },
      include: {
        period: { select: { id: true, isRpkRatified: true } },
      },
    });

    if (!existing) {
      throw new ManagementError("Usulan program kerja tidak ditemukan", 404);
    }

    if (existing.period?.isRpkRatified) {
      throw new ManagementError(
        "RPK periode ini sudah disahkan. Buka revisi RPK terlebih dahulu.",
        400
      );
    }

    const updated = await prisma.program.update({
      where: { id },
      data: {
        rpkStatus: parsed.data.status,
        rpkReviewNote: parsed.data.reviewNote ?? null,
        rpkDecidedById:
          parsed.data.status === RpkApprovalStatus.PENDING
            ? null
            : authResult.user.id,
        rpkDecidedAt:
          parsed.data.status === RpkApprovalStatus.PENDING ? null : new Date(),
        isActive: parsed.data.status === RpkApprovalStatus.APPROVED,
      },
    });

    emitManagementEvent({
      type: "rpk_updated",
      periodId: existing.periodId ?? undefined,
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menyimpan keputusan review RPK"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
