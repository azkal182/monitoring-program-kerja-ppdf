import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  ManagementPeriodStatus,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { ratifyPeriodSchema } from "@/lib/validations/management";
import {
  backfillActiveTenuresForPeriod,
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const parsed = ratifyPeriodSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const ratified = await prisma.$transaction(async (tx) => {
      const period = await tx.managementPeriod.findUnique({
        where: { id },
        include: {
          cabinets: {
            select: {
              id: true,
              name: true,
              hasMembers: true,
              headIdSantri: true,
              headName: true,
              headBoyong: true,
              headSidafaStatus: true,
            },
          },
        },
      });

      if (!period) {
        throw new ManagementError("Periode tidak ditemukan", 404);
      }

      if (period.isRatified) {
        throw new ManagementError(
          "Hasil rapat konsolidasi periode ini sudah disahkan.",
          409
        );
      }

      if (period.cabinets.length === 0) {
        throw new ManagementError(
          "Belum ada kabinet yang terdaftar pada periode ini.",
          400
        );
      }

      const pendingByCabinet = await tx.consolidationCandidate.groupBy({
        by: ["cabinetId"],
        where: {
          periodId: id,
          status: CandidateStatus.PENDING,
          cabinet: { hasMembers: true },
        },
        _count: { id: true },
      });

      if (pendingByCabinet.length > 0) {
        const cabinetMap = new Map(
          period.cabinets.map((c) => [c.id, c.name])
        );
        const detailLabels = pendingByCabinet.map(
          (row) =>
            `${cabinetMap.get(row.cabinetId) ?? "Kabinet"} (${row._count.id})`
        );
        throw new ManagementError(
          `Semua kandidat berstatus Menunggu harus diputuskan terlebih dahulu sebelum pengesahan: ${detailLabels.join(", ")}.`,
          409,
          { conflictType: "PENDING_CANDIDATES" }
        );
      }

      // Guard against any legacy boyong/nonaktif leader, cabinet head, or approved member before sealing
      if (
        period.leaderIdSantri &&
        (period.leaderBoyong === true ||
          (period.leaderSidafaStatus && period.leaderSidafaStatus !== "aktif"))
      ) {
        throw new ManagementError(
          `Ketua Pondok (${period.leaderName ?? period.leaderIdSantri}) berstatus boyong/nonaktif. Ganti atau keluarkan terlebih dahulu sebelum mengesahkan.`,
          409
        );
      }

      const invalidHeadCabinet = period.cabinets.find(
        (c) =>
          c.headIdSantri &&
          (c.headBoyong === true ||
            (c.headSidafaStatus && c.headSidafaStatus !== "aktif"))
      );
      if (invalidHeadCabinet) {
        throw new ManagementError(
          `Ketua ${invalidHeadCabinet.name} (${invalidHeadCabinet.headName ?? invalidHeadCabinet.headIdSantri}) berstatus boyong/nonaktif. Ganti atau keluarkan terlebih dahulu sebelum mengesahkan.`,
          409
        );
      }

      const invalidApproved = await tx.consolidationCandidate.findFirst({
        where: {
          periodId: id,
          status: CandidateStatus.APPROVED,
          OR: [{ boyong: true }, { sidafaStatus: { not: "aktif" } }],
        },
        select: { nama: true },
      });

      if (invalidApproved) {
        throw new ManagementError(
          `Terdapat anggota disetujui yang berstatus boyong/nonaktif (${invalidApproved.nama}). Keluarkan terlebih dahulu sebelum mengesahkan.`,
          409
        );
      }

      await backfillActiveTenuresForPeriod(tx, id, authResult.user.id);

      const nextStatus =
        period.status === ManagementPeriodStatus.OPERATIONAL
          ? ManagementPeriodStatus.OPERATIONAL
          : ManagementPeriodStatus.PLANNING;

      return tx.managementPeriod.update({
        where: { id },
        data: {
          status: nextStatus,
          isRatified: true,
          isSubmissionLocked: true,
          ratifiedAt: new Date(),
          ratifiedById: authResult.user.id,
          ratificationNote: parsed.data.ratificationNote || null,
        },
        include: {
          ratifiedBy: { select: { id: true, name: true, username: true } },
        },
      });
    });

    emitManagementEvent({
      type: "period_ratified",
      periodId: id,
    });

    return NextResponse.json(ratified);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengesahkan hasil rapat konsolidasi"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
