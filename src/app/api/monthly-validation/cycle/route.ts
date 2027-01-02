import { NextRequest, NextResponse } from "next/server";
import {
  ManagementPeriodStatus,
  MonthlyValidationCycleStatus,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { reopenValidationCycleSchema } from "@/lib/validations/rpk";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import {
  ensureValidationCycle,
  getJakartaNowParts,
} from "@/server/monthly-validation";
import { syncSchedulesForMonth } from "@/server/schedule-generator";

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const body = await request.json();
    const { action, year, month, reopenedReason } = body ?? {};

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
    ) {
      throw new ManagementError("Bulan dan tahun tidak valid", 400);
    }

    const period = await prisma.managementPeriod.findFirst({
      where: {
        status: {
          in: [
            ManagementPeriodStatus.OPERATIONAL,
            ManagementPeriodStatus.PLANNING,
          ],
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      select: { id: true, status: true },
    });

    if (!period) {
      throw new ManagementError(
        "Belum ada periode operasional atau masa raker yang aktif",
        400
      );
    }

    if (action === "reopen") {
      const parsed = reopenValidationCycleSchema.safeParse({
        year,
        month,
        reopenedReason,
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Alasan wajib diisi" },
          { status: 400 }
        );
      }

      const cycle = await ensureValidationCycle(period.id, year, month);
      if (cycle.evaluationLockedAt) {
        throw new ManagementError(
          "Evaluasi bulan ini sudah dikunci sehingga tidak bisa dibuka kembali",
          400
        );
      }

      const updated = await prisma.monthlyValidationCycle.update({
        where: { id: cycle.id },
        data: {
          status: MonthlyValidationCycleStatus.REOPENED_MIDMONTH,
          reopenedAt: new Date(),
          reopenedReason: parsed.data.reopenedReason,
        },
      });
      return NextResponse.json(updated);
    }

    if (action === "close") {
      const cycle = await ensureValidationCycle(period.id, year, month);
      const updated = await prisma.monthlyValidationCycle.update({
        where: { id: cycle.id },
        data: {
          status: MonthlyValidationCycleStatus.CLOSED,
          closedAt: new Date(),
        },
      });

      let syncResult = { created: 0, removedPaused: 0 };
      if (period.status === ManagementPeriodStatus.OPERATIONAL) {
        const today = getJakartaNowParts();
        const fromDay =
          year === today.year && month === today.month ? today.day : 1;
        syncResult = await syncSchedulesForMonth({ year, month, fromDay });
      }

      return NextResponse.json({ cycle: updated, syncResult });
    }

    if (action === "sync_schedules") {
      if (period.status !== ManagementPeriodStatus.OPERATIONAL) {
        throw new ManagementError(
          "Sinkronisasi jadwal hanya dapat dijalankan saat periode sudah Operasional Aktif",
          400
        );
      }
      const today = getJakartaNowParts();
      const fromDay =
        year === today.year && month === today.month ? today.day : 1;
      const syncResult = await syncSchedulesForMonth({ year, month, fromDay });
      return NextResponse.json({ syncResult });
    }

    throw new ManagementError("Aksi siklus validasi tidak dikenali", 400);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memproses siklus validasi bulanan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
