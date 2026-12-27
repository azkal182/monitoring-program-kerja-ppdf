import { NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { getDivisionAccountCoverage } from "@/server/user-coverage";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.user.role !== Role.ADMIN) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses" },
        { status: 403 }
      );
    }

    const coverage = await getDivisionAccountCoverage();
    return NextResponse.json(coverage);
  } catch (error) {
    console.error("Error fetching division account coverage:", error);
    return NextResponse.json(
      { error: "Gagal mengambil ringkasan kelengkapan akun departemen" },
      { status: 500 }
    );
  }
}
