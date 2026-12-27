import { NextRequest, NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import { renderPeriodCoordinatorsPdf } from "@/server/period-coordinators-pdf";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireManagementRole([Role.ADMIN]);
    if (authResult.error) return authResult.error;

    const { id } = await params;

    const period = await prisma.managementPeriod.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        leaderName: true,
        cabinets: {
          orderBy: [{ order: "asc" }, { name: "asc" }],
          select: {
            name: true,
            headName: true,
            division: {
              select: {
                users: {
                  where: { role: Role.KOORDINATOR },
                  select: { username: true },
                  orderBy: { username: "asc" },
                },
              },
            },
          },
        },
      },
    });

    if (!period) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }

    const pdfBuffer = await renderPeriodCoordinatorsPdf({
      periodName: period.name,
      leaderName: period.leaderName,
      rows: period.cabinets.map((cab) => ({
        cabinetName: cab.name,
        headName: cab.headName,
        coordinatorUsernames: cab.division.users.map((u) => u.username),
      })),
      generatedBy: authResult.user.name || authResult.user.username,
      generatedAt: new Date(),
    });

    const slug = slugify(period.name) || "periode";
    const filename = `koordinator-ketua-${slug}.pdf`;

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
      "Gagal mengekspor PDF koordinator periode"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
