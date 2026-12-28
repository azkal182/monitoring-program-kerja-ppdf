import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { parseLegacyOfficersExcel } from "@/server/legacy-officers";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { emitManagementEvent } from "@/server/management-events";

const MAX_EXCEL_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const formData = await request.formData();
    const file = formData.get("file");
    const modeRaw = formData.get("mode");
    const batchLabelRaw = formData.get("batchLabel");

    if (!(file instanceof File)) {
      throw new ManagementError("File Excel (.xlsx) wajib diunggah", 400);
    }

    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith(".xlsx")) {
      throw new ManagementError(
        "Format file harus Excel (.xlsx). Jika file masih .xls atau .csv, simpan ulang sebagai .xlsx terlebih dahulu.",
        400
      );
    }

    if (file.size === 0 || file.size > MAX_EXCEL_BYTES) {
      throw new ManagementError(
        "Ukuran file tidak valid (maksimal 5 MB)",
        400
      );
    }

    const mode = modeRaw === "replace" ? "replace" : "upsert";
    const batchLabel =
      typeof batchLabelRaw === "string" && batchLabelRaw.trim()
        ? batchLabelRaw.trim().slice(0, 100)
        : null;

    const buffer = await file.arrayBuffer();
    let parsed;
    try {
      parsed = await parseLegacyOfficersExcel(buffer);
    } catch (err) {
      throw new ManagementError(
        err instanceof Error
          ? err.message
          : "Gagal membaca file Excel. Pastikan format .xlsx valid.",
        400
      );
    }

    if (parsed.rows.length === 0) {
      throw new ManagementError(
        "Tidak ada baris data valid (NIS & Nama Santri) yang ditemukan di file Excel.",
        400
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      if (mode === "replace") {
        await tx.legacyOfficer.deleteMany({});
        await tx.legacyOfficer.createMany({
          data: parsed.rows.map((row) => ({
            nis: row.nis,
            nama: row.nama,
            oldUnit: row.oldUnit,
            alamat: row.alamat,
            batchLabel,
          })),
          skipDuplicates: true,
        });

        return {
          mode,
          importedCount: parsed.rows.length,
          createdCount: parsed.rows.length,
          updatedCount: 0,
          skippedRows: parsed.skippedRows,
        };
      }

      // Upsert mode: preserve existing followUpStatus & followUpNote for matching NIS
      const existing = await tx.legacyOfficer.findMany({
        select: { nis: true },
      });
      const existingNisSet = new Set(existing.map((e) => e.nis));

      const toCreate = parsed.rows.filter((r) => !existingNisSet.has(r.nis));
      const toUpdate = parsed.rows.filter((r) => existingNisSet.has(r.nis));

      if (toCreate.length > 0) {
        await tx.legacyOfficer.createMany({
          data: toCreate.map((row) => ({
            nis: row.nis,
            nama: row.nama,
            oldUnit: row.oldUnit,
            alamat: row.alamat,
            batchLabel,
          })),
          skipDuplicates: true,
        });
      }

      for (const row of toUpdate) {
        await tx.legacyOfficer.update({
          where: { nis: row.nis },
          data: {
            nama: row.nama,
            oldUnit: row.oldUnit,
            alamat: row.alamat,
            ...(batchLabel !== null && { batchLabel }),
          },
        });
      }

      return {
        mode,
        importedCount: parsed.rows.length,
        createdCount: toCreate.length,
        updatedCount: toUpdate.length,
        skippedRows: parsed.skippedRows,
      };
    });

    emitManagementEvent({ type: "legacy_updated" });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengimpor file Excel pengurus lama"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
