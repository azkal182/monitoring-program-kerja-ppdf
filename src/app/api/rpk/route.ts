import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import {
  handleManagementError,
  requireManagementRole,
} from "@/server/management";
import { getRpkWorkspaceData } from "@/server/rpk";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const periodId = request.nextUrl.searchParams.get("periodId");
    const data = await getRpkWorkspaceData(periodId);

    return NextResponse.json(data);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memuat data Rapat Program Kerja (RPK)"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
