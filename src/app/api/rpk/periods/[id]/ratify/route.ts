import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { rpkRatifySchema } from "@/lib/validations/rpk";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";
import { getRpkWorkspaceData } from "@/server/rpk";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = rpkRatifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const workspace = await getRpkWorkspaceData(id);
    if (!workspace.period || workspace.period.id !== id) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }
    if (workspace.period.isRpkRatified) {
      throw new ManagementError("RPK periode ini sudah disahkan", 400);
    }
    if (!workspace.summary.canRatify) {
      throw new ManagementError(
        workspace.summary.blockers[0] ||
          "RPK belum memenuhi syarat pengesahan",
        400,
        { blockers: workspace.summary.blockers }
      );
    }

    const updated = await prisma.managementPeriod.update({
      where: { id },
      data: {
        isRpkRatified: true,
        isRpkSubmissionLocked: true,
        rpkRatifiedAt: new Date(),
        rpkRatifiedById: authResult.user.id,
        rpkRatificationNote: parsed.data.rpkRatificationNote || null,
      },
      select: {
        id: true,
        isRpkRatified: true,
        rpkRatifiedAt: true,
      },
    });

    emitManagementEvent({ type: "rpk_updated", periodId: id });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengesahkan Rapat Program Kerja (RPK)"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;

    const period = await prisma.managementPeriod.findUnique({
      where: { id },
      select: { id: true, isRpkRatified: true },
    });

    if (!period) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }
    if (!period.isRpkRatified) {
      throw new ManagementError("RPK periode ini belum disahkan", 400);
    }

    const updated = await prisma.managementPeriod.update({
      where: { id },
      data: {
        isRpkRatified: false,
        rpkRatifiedAt: null,
        rpkRatifiedById: null,
        rpkRatificationNote: null,
      },
      select: { id: true, isRpkRatified: true },
    });

    emitManagementEvent({ type: "rpk_updated", periodId: id });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal membuka revisi pengesahan RPK"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
