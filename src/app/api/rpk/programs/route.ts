import { NextRequest, NextResponse } from "next/server";
import {
  Prisma,
} from "@/generated/prisma/client";
import {
  Role,
  RpkApprovalStatus,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { rpkProgramSchema } from "@/lib/validations/rpk";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const body = await request.json();
    const { periodId, directApprove, ...rest } = body ?? {};
    const parsed = rpkProgramSchema.safeParse(rest);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data RPK tidak valid" },
        { status: 400 }
      );
    }

    if (!periodId || typeof periodId !== "string") {
      throw new ManagementError("Periode wajib ditentukan", 400);
    }

    const isAdmin = authResult.user.role === Role.ADMIN;
    const divisionId = isAdmin
      ? parsed.data.divisionId
      : authResult.user.divisionId;

    if (!divisionId) {
      throw new ManagementError("Divisi/kabinet wajib dipilih", 400);
    }

    const period = await prisma.managementPeriod.findUnique({
      where: { id: periodId },
      select: {
        id: true,
        isActive: true,
        isRpkSubmissionLocked: true,
        isRpkRatified: true,
        cabinets: {
          where: { divisionId },
          select: { id: true, name: true },
        },
      },
    });

    if (!period) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }
    if (period.cabinets.length === 0) {
      throw new ManagementError(
        "Divisi ini tidak terdaftar sebagai kabinet pada periode tersebut",
        400
      );
    }
    if (period.isRpkRatified) {
      throw new ManagementError(
        "RPK periode ini sudah disahkan. Buka revisi RPK terlebih dahulu jika ingin menambah program kerja.",
        400
      );
    }
    if (!isAdmin && period.isRpkSubmissionLocked) {
      throw new ManagementError(
        "Setoran draf RPK sedang dikunci oleh Admin untuk pembahasan rapat.",
        403
      );
    }

    const initialStatus =
      isAdmin && Boolean(directApprove)
        ? RpkApprovalStatus.APPROVED
        : RpkApprovalStatus.PENDING;

    const created = await prisma.program.create({
      data: {
        periodId: period.id,
        divisionId,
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
        rpkStatus: initialStatus,
        rpkSubmittedById: authResult.user.id,
        rpkDecidedById:
          initialStatus === RpkApprovalStatus.APPROVED
            ? authResult.user.id
            : null,
        rpkDecidedAt:
          initialStatus === RpkApprovalStatus.APPROVED ? new Date() : null,
        isActive: initialStatus === RpkApprovalStatus.APPROVED,
      },
    });

    emitManagementEvent({
      type: "rpk_updated",
      periodId: period.id,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menyimpan usulan program kerja RPK"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
