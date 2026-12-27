import { NextRequest, NextResponse } from "next/server";
import { LegacyOfficerFollowUpStatus, Role } from "@/generated/prisma/enums";
import {
  buildLegacyOfficersExcelBuffer,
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
    const authResult = await requireManagementRole([Role.ADMIN]);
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

    const buffer = await buildLegacyOfficersExcelBuffer(overview);
    const suffix =
      matchStatus === "UNASSIGNED"
        ? "belum-masuk-kandidat"
        : matchStatus.toLowerCase();
    const filename = `pendataan-pengurus-lama-${suffix}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengekspor data pengurus lama"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
