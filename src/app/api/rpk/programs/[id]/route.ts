import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { Role, RpkApprovalStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { rpkProgramSchema } from "@/lib/validations/rpk";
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
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const parsed = rpkProgramSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data RPK tidak valid" },
        { status: 400 }
      );
    }

    const existing = await prisma.program.findUnique({
      where: { id },
      include: {
        period: {
          select: {
            id: true,
            isRpkSubmissionLocked: true,
            isRpkRatified: true,
          },
        },
      },
    });

    if (!existing) {
      throw new ManagementError("Usulan program kerja tidak ditemukan", 404);
    }

    const isAdmin = authResult.user.role === Role.ADMIN;

    if (existing.period?.isRpkRatified) {
      throw new ManagementError(
        "RPK periode ini sudah disahkan. Buka revisi RPK terlebih dahulu.",
        400
      );
    }

    if (!isAdmin) {
      if (existing.divisionId !== authResult.user.divisionId) {
        throw new ManagementError(
          "Anda tidak memiliki akses mengubah program kerja divisi lain",
          403
        );
      }
      if (existing.period?.isRpkSubmissionLocked) {
        throw new ManagementError(
          "Setoran draf RPK sedang dikunci oleh Admin.",
          403
        );
      }
      if (
        existing.rpkStatus !== RpkApprovalStatus.PENDING &&
        existing.rpkStatus !== RpkApprovalStatus.REVISION_NEEDED
      ) {
        throw new ManagementError(
          "Program kerja yang sudah disetujui/ditolak hanya dapat diubah oleh Admin.",
          400
        );
      }
    }

    // Jika Koordinator mengedit proker yang berstatus REVISION_NEEDED, otomatis kembalikan ke PENDING agar ditinjau ulang
    const nextStatus =
      !isAdmin && existing.rpkStatus === RpkApprovalStatus.REVISION_NEEDED
        ? RpkApprovalStatus.PENDING
        : existing.rpkStatus;

    const updated = await prisma.program.update({
      where: { id },
      data: {
        name: parsed.data.name,
        description: parsed.data.description || null,
        mechanism: parsed.data.mechanism,
        targetOutcome: parsed.data.targetOutcome,
        scheduleType: parsed.data.scheduleType,
        scheduleDays: parsed.data.scheduleDays,
        scheduleMonthDays: parsed.data.scheduleMonthDays,
        customDates: parsed.data.customDates.map((d) => new Date(d)),
        scheduleTime: parsed.data.scheduleTime || null,
        reportingMethod: parsed.data.reportingMethod,
        timingMode: parsed.data.timingMode,
        graceMinutes: parsed.data.graceMinutes,
        sessionDurationMinutes: parsed.data.sessionDurationMinutes ?? null,
        requireLiveCamera: parsed.data.requireLiveCamera,
        checklistItems: parsed.data.checklistItems
          ? (parsed.data.checklistItems as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        targetMetricValue: parsed.data.targetMetricValue ?? null,
        targetMetricUnit: parsed.data.targetMetricUnit || null,
        requirementType: parsed.data.requirementType,
        minUploads: parsed.data.minUploads,
        rpkStatus: nextStatus,
        ...(isAdmin && parsed.data.divisionId
          ? { divisionId: parsed.data.divisionId }
          : {}),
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
      "Gagal memperbarui usulan program kerja RPK"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const { id } = await params;

    const existing = await prisma.program.findUnique({
      where: { id },
      include: {
        period: {
          select: {
            id: true,
            isRpkSubmissionLocked: true,
            isRpkRatified: true,
          },
        },
      },
    });

    if (!existing) {
      throw new ManagementError("Usulan program kerja tidak ditemukan", 404);
    }

    const isAdmin = authResult.user.role === Role.ADMIN;

    if (existing.period?.isRpkRatified) {
      throw new ManagementError(
        "RPK periode ini sudah disahkan. Buka revisi RPK terlebih dahulu.",
        400
      );
    }

    if (!isAdmin) {
      if (existing.divisionId !== authResult.user.divisionId) {
        throw new ManagementError(
          "Anda tidak memiliki akses menghapus program kerja divisi lain",
          403
        );
      }
      if (existing.period?.isRpkSubmissionLocked) {
        throw new ManagementError(
          "Setoran draf RPK sedang dikunci oleh Admin.",
          403
        );
      }
      if (
        existing.rpkStatus !== RpkApprovalStatus.PENDING &&
        existing.rpkStatus !== RpkApprovalStatus.REVISION_NEEDED
      ) {
        throw new ManagementError(
          "Program kerja yang sudah diputuskan tidak dapat dihapus oleh Koordinator.",
          400
        );
      }
    }

    await prisma.program.delete({ where: { id } });

    emitManagementEvent({
      type: "rpk_updated",
      periodId: existing.periodId ?? undefined,
    });

    return NextResponse.json({ message: "Usulan program kerja dihapus" });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menghapus usulan program kerja RPK"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
