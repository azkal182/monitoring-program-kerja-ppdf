import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { updateLegacyOfficerSchema } from "@/lib/validations/management";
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
    const parsed = updateLegacyOfficerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const existing = await prisma.legacyOfficer.findUnique({ where: { id } });
    if (!existing) {
      throw new ManagementError("Data pengurus lama tidak ditemukan", 404);
    }

    const updated = await prisma.legacyOfficer.update({
      where: { id },
      data: {
        ...(parsed.data.nama !== undefined && { nama: parsed.data.nama }),
        ...(parsed.data.oldUnit !== undefined && {
          oldUnit: parsed.data.oldUnit || null,
        }),
        ...(parsed.data.alamat !== undefined && {
          alamat: parsed.data.alamat || null,
        }),
        ...(parsed.data.followUpStatus !== undefined && {
          followUpStatus: parsed.data.followUpStatus,
        }),
        ...(parsed.data.followUpNote !== undefined && {
          followUpNote: parsed.data.followUpNote || null,
        }),
      },
    });

    emitManagementEvent({ type: "legacy_updated" });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memperbarui keterangan pengurus lama"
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
    const existing = await prisma.legacyOfficer.findUnique({ where: { id } });
    if (!existing) {
      throw new ManagementError("Data pengurus lama tidak ditemukan", 404);
    }

    await prisma.legacyOfficer.delete({ where: { id } });
    emitManagementEvent({ type: "legacy_updated" });
    return NextResponse.json({
      message: "Data pengurus lama berhasil dihapus",
    });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menghapus data pengurus lama"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
