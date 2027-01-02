import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import {
  handleManagementError,
  requireManagementRole,
} from "@/server/management";
import { getMonthlyValidationWorkspace } from "@/server/monthly-validation";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const yearParam = request.nextUrl.searchParams.get("year");
    const monthParam = request.nextUrl.searchParams.get("month");
    const divisionParam = request.nextUrl.searchParams.get("divisionId");

    const year = yearParam ? Number(yearParam) : undefined;
    const month = monthParam ? Number(monthParam) : undefined;

    const data = await getMonthlyValidationWorkspace({
      year: year && Number.isInteger(year) ? year : undefined,
      month:
        month && Number.isInteger(month) && month >= 1 && month <= 12
          ? month
          : undefined,
      divisionId: divisionParam || null,
    });

    return NextResponse.json(data);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal memuat data validasi proker bulanan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
