import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSystemPeriodState } from "@/server/period-context";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const state = await getSystemPeriodState();
    return NextResponse.json(state);
  } catch (error) {
    console.error("Error fetching system period state:", error);
    return NextResponse.json(
      { error: "Gagal mengambil status periode sistem" },
      { status: 500 }
    );
  }
}
