import { NextRequest, NextResponse } from "next/server";
import { Role, type Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { getDivisionAccountCoverage } from "@/server/user-coverage";
import { renderUsersPdf } from "@/server/users-pdf";

const VALID_ROLES = new Set<string>([Role.ADMIN, Role.KOORDINATOR, Role.ANGGOTA]);

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.user.role !== Role.ADMIN) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses untuk mengekspor pengguna" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const roleParam = searchParams.get("role");
    const divisionId = searchParams.get("divisionId");
    const search = searchParams.get("search")?.trim();

    const roleFilter =
      roleParam && VALID_ROLES.has(roleParam) ? (roleParam as Role) : undefined;

    const where: Prisma.UserWhereInput = {
      ...(roleFilter && { role: roleFilter }),
      ...(divisionId && divisionId !== "all" && { divisionId }),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { username: { contains: search, mode: "insensitive" } },
              {
                division: {
                  name: { contains: search, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };

    const [users, coverage] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          name: true,
          username: true,
          role: true,
          division: { select: { name: true } },
          createdAt: true,
        },
        orderBy: [{ role: "asc" }, { name: "asc" }],
      }),
      getDivisionAccountCoverage(),
    ]);

    const pdfBuffer = await renderUsersPdf({
      users: users.map((u) => ({
        name: u.name,
        username: u.username,
        role: u.role,
        divisionName: u.division?.name ?? null,
        createdAt: u.createdAt,
      })),
      roleFilter,
      coverage,
      generatedBy: session.user.name || session.user.username,
      generatedAt: new Date(),
    });

    const roleSuffix = roleFilter ? roleFilter.toLowerCase() : "semua-role";
    const filename = `daftar-pengguna-${roleSuffix}.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Error exporting users PDF:", error);
    return NextResponse.json(
      { error: "Gagal mengekspor PDF data pengguna" },
      { status: 500 }
    );
  }
}
