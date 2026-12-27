import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  searchActiveNonBoyongStudents,
  SidafaApiError,
} from "@/server/sidafa";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role !== "ADMIN" && session.user.role !== "KOORDINATOR") {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke direktori santri" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const rawSearch = (
      searchParams.get("search") ??
      searchParams.get("q") ??
      ""
    ).trim();
    const limitParam = Number(searchParams.get("limit") ?? "20");
    const periodIdParam = searchParams.get("periodId");
    const cabinetIdParam = searchParams.get("cabinetId");

    const limit =
      Number.isFinite(limitParam) && limitParam >= 1
        ? Math.min(50, Math.floor(limitParam))
        : 20;

    if (rawSearch.length === 1) {
      return NextResponse.json({
        success: true,
        message: "Ketik minimal 2 karakter untuk mencari santri",
        data: [],
        meta: {
          count: 0,
          limit,
          query: rawSearch,
        },
      });
    }

    const result = await searchActiveNonBoyongStudents({
      search: rawSearch || undefined,
      limit,
      signal: request.signal,
    });

    const studentIds = result.data.map((student) => student.idSantri);

    // Enrich with assignment/proposal context in the target/active period
    const period = periodIdParam
      ? await prisma.managementPeriod.findUnique({
          where: { id: periodIdParam },
          include: {
            cabinets: {
              select: {
                id: true,
                name: true,
                headIdSantri: true,
              },
            },
          },
        })
      : await prisma.managementPeriod.findFirst({
          where: { isActive: true },
          include: {
            cabinets: {
              select: {
                id: true,
                name: true,
                headIdSantri: true,
              },
            },
          },
        });

    const candidates =
      period && studentIds.length > 0
        ? await prisma.consolidationCandidate.findMany({
            where: {
              periodId: period.id,
              idSantri: { in: studentIds },
            },
            select: {
              id: true,
              cabinetId: true,
              idSantri: true,
              status: true,
              cabinet: { select: { id: true, name: true } },
            },
          })
        : [];

    const candidatesByStudent = new Map<string, typeof candidates>();
    for (const candidate of candidates) {
      const list = candidatesByStudent.get(candidate.idSantri) ?? [];
      list.push(candidate);
      candidatesByStudent.set(candidate.idSantri, list);
    }

    const enrichedData = result.data.map((student) => {
      let currentRole: {
        type: "KETUA_PONDOK" | "KETUA_KABINET" | "ANGGOTA";
        label: string;
        cabinetId?: string;
        cabinetName?: string;
      } | null = null;

      if (period) {
        if (period.leaderIdSantri === student.idSantri) {
          currentRole = {
            type: "KETUA_PONDOK",
            label: "Ketua Pondok",
          };
        } else {
          const headCabinet = period.cabinets.find(
            (cabinet) => cabinet.headIdSantri === student.idSantri
          );
          if (headCabinet) {
            currentRole = {
              type: "KETUA_KABINET",
              label: `Ketua ${headCabinet.name}`,
              cabinetId: headCabinet.id,
              cabinetName: headCabinet.name,
            };
          }
        }
      }

      const studentCandidates = candidatesByStudent.get(student.idSantri) ?? [];
      const approvedCandidate = studentCandidates.find(
        (c) => c.status === "APPROVED"
      );

      if (!currentRole && approvedCandidate) {
        currentRole = {
          type: "ANGGOTA",
          label: `Anggota ${approvedCandidate.cabinet.name}`,
          cabinetId: approvedCandidate.cabinet.id,
          cabinetName: approvedCandidate.cabinet.name,
        };
      }

      const proposedInCabinets = studentCandidates.map((c) => ({
        cabinetId: c.cabinetId,
        cabinetName: c.cabinet.name,
        status: c.status,
      }));

      const selectedCabinetProposal = cabinetIdParam
        ? (studentCandidates.find((c) => c.cabinetId === cabinetIdParam) ??
          null)
        : null;

      const alreadyProposedInSelectedCabinet = Boolean(selectedCabinetProposal);

      return {
        ...student,
        periodContext: period
          ? {
              periodId: period.id,
              periodName: period.name,
              currentRole,
              alreadyProposedInSelectedCabinet,
              selectedCabinetProposalStatus:
                selectedCabinetProposal?.status ?? null,
              proposedInCabinets,
            }
          : null,
      };
    });

    return NextResponse.json({
      ...result,
      data: enrichedData,
    });
  } catch (error) {
    if (error instanceof SidafaApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("Error querying SIDAFA students:", error);
    return NextResponse.json(
      { error: "Gagal mengambil daftar santri dari SIDAFA" },
      { status: 500 }
    );
  }
}
