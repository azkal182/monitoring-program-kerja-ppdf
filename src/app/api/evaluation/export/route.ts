import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { getMonthlyEvaluationReport } from "@/server/monthly-evaluation";
import { renderMonthlyEvaluationPdf } from "@/server/monthly-evaluation-pdf";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const yearParam = request.nextUrl.searchParams.get("year");
    const monthParam = request.nextUrl.searchParams.get("month");
    const year = yearParam ? Number(yearParam) : undefined;
    const month = monthParam ? Number(monthParam) : undefined;

    const report = await getMonthlyEvaluationReport({
      year: year && Number.isInteger(year) ? year : undefined,
      month:
        month && Number.isInteger(month) && month >= 1 && month <= 12
          ? month
          : undefined,
    });

    if (!report.period) {
      throw new ManagementError("Belum ada periode kepengurusan aktif", 404);
    }

    const issues = report.sessions.filter(
      (s) =>
        s.issueNote ||
        s.verificationStatus === "INVALID" ||
        s.status === "COMPLETED_WITH_ISSUE" ||
        s.status === "PARTIAL"
    );

    const pdfBuffer = await renderMonthlyEvaluationPdf({
      periodName: report.period.name,
      year: report.year,
      month: report.month,
      isLocked: Boolean(report.evaluationLockedAt),
      overall: report.overall,
      divisions: report.divisions,
      issues,
      generatedBy: authResult.user.name || authResult.user.username,
      generatedAt: new Date(),
    });

    const filename = `evaluasi-bulanan-${report.year}-${String(report.month).padStart(2, "0")}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengekspor PDF evaluasi bulanan"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
