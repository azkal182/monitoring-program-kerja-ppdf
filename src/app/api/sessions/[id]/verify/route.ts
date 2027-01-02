import { NextRequest, NextResponse } from "next/server";
import { Role, VerificationStatus } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { reportVerifySchema } from "@/lib/validations/rpk";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;
    const body = await request.json();
    const parsed = reportVerifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data verifikasi tidak valid" },
        { status: 400 }
      );
    }

    const existing = await prisma.session.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new ManagementError("Laporan sesi tidak ditemukan", 404);
    }

    const updated = await prisma.session.update({
      where: { id },
      data: {
        verificationStatus: parsed.data.verificationStatus,
        verificationNote: parsed.data.verificationNote ?? null,
        verifiedById:
          parsed.data.verificationStatus === VerificationStatus.UNVERIFIED
            ? null
            : authResult.user.id,
        verifiedAt:
          parsed.data.verificationStatus === VerificationStatus.UNVERIFIED
            ? null
            : new Date(),
      },
      select: {
        id: true,
        verificationStatus: true,
        verificationNote: true,
        verifiedAt: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menyimpan hasil spot-check verifikasi"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
