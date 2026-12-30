import { NextRequest, NextResponse } from "next/server";
import { CandidateStatus, Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import {
  handleManagementError,
  ManagementError,
  requireManagementRole,
} from "@/server/management";
import {
  renderPeriodAttendancePdf,
  type AttendanceOfficerRow,
} from "@/server/period-attendance-pdf";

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
        cabinets: {
          orderBy: [{ order: "asc" }, { name: "asc" }],
          select: {
            name: true,
            candidates: {
              where: { status: CandidateStatus.APPROVED },
              orderBy: [{ nama: "asc" }],
              select: {
                nis: true,
                nama: true,
              },
            },
          },
        },
      },
    });

    if (!period) {
      throw new ManagementError("Periode tidak ditemukan", 404);
    }

    // Kecualikan Ketua Pondok & Ketua Kabinet/Departemen — hanya Anggota aktif
    const rows: AttendanceOfficerRow[] = [];
    for (const cab of period.cabinets) {
      for (const member of cab.candidates) {
        rows.push({
          nama: member.nama,
          nis: member.nis,
          cabinetName: cab.name,
        });
      }
    }

    const pdfBuffer = await renderPeriodAttendancePdf({
      periodName: period.name,
      rows,
      generatedBy: authResult.user.name || authResult.user.username,
      generatedAt: new Date(),
    });

    const slug = slugify(period.name) || "periode";
    const filename = `absensi-pengurus-${slug}.pdf`;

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
      "Gagal mengekspor PDF absensi pengurus"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
