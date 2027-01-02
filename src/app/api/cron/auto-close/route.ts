import { NextRequest, NextResponse } from "next/server";
import { assertCronAuth } from "@/lib/cron";
import { getOperationalPeriod } from "@/server/period-context";
import { runSmartAutoClose } from "@/server/reporting-timeliness";

/**
 * Cron endpoint for Smart Auto-Close on START_FINISH_AUTO DRAFT sessions.
 * Can be called every 15-30 minutes.
 */
export async function GET(request: NextRequest) {
  try {
    const unauthorized = assertCronAuth(request);
    if (unauthorized) return unauthorized;

    const operationalPeriod = await getOperationalPeriod();
    if (!operationalPeriod) {
      return NextResponse.json({
        success: true,
        skipped: true,
        message: "Skipped: belum ada periode operasional aktif",
      });
    }

    const result = await runSmartAutoClose();

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Error running smart auto-close:", error);
    return NextResponse.json(
      { error: "Gagal menjalankan auto-close sesi" },
      { status: 500 }
    );
  }
}
