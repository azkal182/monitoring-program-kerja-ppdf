import { NextRequest, NextResponse } from "next/server";
import { LegacyOfficerFollowUpStatus, Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  getLegacyOfficersOverview,
  type LegacyMatchStatus,
} from "@/server/legacy-officers";
import {
  handleManagementError,
  requireManagementRole,
} from "@/server/management";

const VALID_MATCH_STATUSES = new Set<string>([
  "ALL",
  "UNASSIGNED",
  "CLOSED",
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

const VALID_FOLLOWUP_STATUSES = new Set<string>([
  "ALL",
  LegacyOfficerFollowUpStatus.BELUM_DITENTUKAN,
  LegacyOfficerFollowUpStatus.LANJUT,
  LegacyOfficerFollowUpStatus.BOYONG,
  LegacyOfficerFollowUpStatus.TIDAK_LANJUT,
]);

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const { searchParams } = new URL(request.url);
    const matchStatusParam = searchParams.get("matchStatus") ?? "ALL";
    const followUpParam = searchParams.get("followUpStatus") ?? "ALL";
    const oldUnit = searchParams.get("oldUnit") ?? "ALL";
    const search = searchParams.get("search") ?? undefined;

    const matchStatus = VALID_MATCH_STATUSES.has(matchStatusParam)
      ? (matchStatusParam as LegacyMatchStatus | "ALL")
      : "ALL";
    const followUpStatus = VALID_FOLLOWUP_STATUSES.has(followUpParam)
      ? (followUpParam as LegacyOfficerFollowUpStatus | "ALL")
      : "ALL";

    const overview = await getLegacyOfficersOverview({
      matchStatus,
      followUpStatus,
      oldUnit,
      search,
    });

    return NextResponse.json(overview);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memuat data pendataan pengurus lama"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}

export async function DELETE() {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const result = await prisma.legacyOfficer.deleteMany({});
    return NextResponse.json({
      deletedCount: result.count,
      message: `${result.count} data pengurus lama berhasil dihapus`,
    });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menghapus semua data pengurus lama"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
