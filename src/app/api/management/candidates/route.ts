import { NextRequest, NextResponse } from "next/server";
import {
  CandidateStatus,
  OfficerEntrySource,
  OfficerPositionType,
  Role,
} from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";
import { submitCandidateSchema } from "@/lib/validations/management";
import {
  assertPeriodNotRatified,
  assertStudentAvailableForPosition,
  getPeriodStructureWithConflicts,
  handleManagementError,
  ManagementError,
  openOfficerTenure,
  requireManagementRole,
  resolveSidafaStudent,
} from "@/server/management";
import { getKepengurusanTargetPeriod } from "@/server/period-context";
import { emitManagementEvent } from "@/server/management-events";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const { searchParams } = new URL(request.url);
    const periodIdParam = searchParams.get("periodId");
    const cabinetIdParam = searchParams.get("cabinetId");
    const viewParam = searchParams.get("view");
    const isConsolidationView = viewParam === "consolidation";

    const period = periodIdParam
      ? await prisma.managementPeriod.findUnique({
          where: { id: periodIdParam },
          select: { id: true },
        })
      : await getKepengurusanTargetPeriod().then((p) =>
          p ? { id: p.id } : null
        );

    if (!period) {
      return NextResponse.json(
        { error: "Belum ada periode kepengurusan aktif" },
        { status: 404 }
      );
    }

    const isAdmin = authResult.user.role === Role.ADMIN;
    let scopeCabinetId: string | undefined = cabinetIdParam ?? undefined;

    if (!isAdmin && !isConsolidationView) {
      if (!authResult.user.divisionId) {
        return NextResponse.json(
          { error: "Akun koordinator belum terhubung ke departemen/kabinet" },
          { status: 403 }
        );
      }
      const ownCabinet = await prisma.periodCabinet.findFirst({
        where: {
          periodId: period.id,
          divisionId: authResult.user.divisionId,
        },
        select: { id: true },
      });
      scopeCabinetId = ownCabinet?.id ?? "__none__";
    }

    const detail = await getPeriodStructureWithConflicts(period.id, {
      scopeCabinetId,
    });

    if (!detail) {
      return NextResponse.json(
        { error: "Periode tidak ditemukan" },
        { status: 404 }
      );
    }

    if (!isAdmin) {
      if (isConsolidationView) {
        return NextResponse.json({
          ...detail,
          officerHistory: [],
        });
      }

      const ownCabinets = detail.cabinets.filter(
        (c) => c.id === scopeCabinetId
      );
      return NextResponse.json({
        ...detail,
        cabinets: ownCabinets,
        officerHistory: [],
        ratificationCheck: {
          canRatify: false,
          blockers: [],
          warnings: [],
          cabinetsWithPending: [],
          cabinetsWithoutHead: [],
          emptyMemberCabinets: [],
        },
      });
    }

    return NextResponse.json(detail);
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal mengambil data kandidat"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireManagementRole([
      Role.ADMIN,
      Role.KOORDINATOR,
    ]);
    if (authResult.error) return authResult.error;

    const body = await request.json();
    const parsed = submitCandidateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const isAdmin = authResult.user.role === Role.ADMIN;
    const { periodId, cabinetId, idSantri, proposalNote, directApprove } =
      parsed.data;

    const student = await resolveSidafaStudent(idSantri);

    const created = await prisma.$transaction(async (tx) => {
      const targetPeriod =
        isAdmin && periodId
          ? await tx.managementPeriod.findUnique({ where: { id: periodId } })
          : await getKepengurusanTargetPeriod().then((p) =>
              p ? tx.managementPeriod.findUnique({ where: { id: p.id } }) : null
            );

      if (!targetPeriod) {
        throw new ManagementError(
          "Belum ada periode kepengurusan aktif",
          404
        );
      }
      assertPeriodNotRatified(targetPeriod);

      if (!isAdmin && targetPeriod.isSubmissionLocked) {
        throw new ManagementError(
          "Setoran kandidat sedang dikunci oleh Admin untuk Rapat Konsolidasi",
          403
        );
      }

      let targetCabinet;
      if (isAdmin) {
        if (!cabinetId) {
          throw new ManagementError("Kabinet tujuan wajib dipilih", 400);
        }
        targetCabinet = await tx.periodCabinet.findFirst({
          where: { id: cabinetId, periodId: targetPeriod.id },
        });
      } else {
        if (!authResult.user.divisionId) {
          throw new ManagementError(
            "Akun koordinator belum terhubung ke departemen/kabinet",
            403
          );
        }
        targetCabinet = await tx.periodCabinet.findFirst({
          where: {
            periodId: targetPeriod.id,
            divisionId: authResult.user.divisionId,
          },
        });
      }

      if (!targetCabinet) {
        throw new ManagementError(
          "Kabinet tidak ditemukan pada periode ini",
          404
        );
      }

      if (!targetCabinet.hasMembers) {
        throw new ManagementError(
          `Kabinet ${targetCabinet.name} tidak memiliki anggota pada periode ini`,
          400
        );
      }

      // Check anti-rangkap: leader, cabinet head, or already approved member
      await assertStudentAvailableForPosition(
        tx,
        targetPeriod.id,
        student.idSantri
      );

      // Check duplicate in same cabinet
      const existingInSameCabinet = await tx.consolidationCandidate.findUnique({
        where: {
          periodId_cabinetId_idSantri: {
            periodId: targetPeriod.id,
            cabinetId: targetCabinet.id,
            idSantri: student.idSantri,
          },
        },
      });

      const shouldApproveNow = isAdmin && directApprove;

      if (
        existingInSameCabinet &&
        !(shouldApproveNow && existingInSameCabinet.status === CandidateStatus.REJECTED)
      ) {
        throw new ManagementError(
          `${student.nama} sudah ada di daftar kandidat ${targetCabinet.name}`,
          409
        );
      }

      const candidate = existingInSameCabinet
        ? await tx.consolidationCandidate.update({
            where: { id: existingInSameCabinet.id },
            data: {
              nis: student.nis,
              nama: student.nama,
              alamat: student.alamat,
              sidafaStatus: student.status,
              boyong: student.boyong,
              proposalNote: proposalNote || existingInSameCabinet.proposalNote,
              status: CandidateStatus.APPROVED,
              decidedAt: new Date(),
              decidedById: authResult.user.id,
              decisionReason: proposalNote || "Ditetapkan langsung oleh Admin",
            },
            include: {
              cabinet: { select: { id: true, name: true, divisionId: true } },
            },
          })
        : await tx.consolidationCandidate.create({
            data: {
              periodId: targetPeriod.id,
              cabinetId: targetCabinet.id,
              idSantri: student.idSantri,
              nis: student.nis,
              nama: student.nama,
              alamat: student.alamat,
              sidafaStatus: student.status,
              boyong: student.boyong,
              proposalNote: proposalNote || null,
              submittedById: authResult.user.id,
              status: shouldApproveNow
                ? CandidateStatus.APPROVED
                : CandidateStatus.PENDING,
              ...(shouldApproveNow && {
                decidedAt: new Date(),
                decidedById: authResult.user.id,
                decisionReason: proposalNote || "Ditetapkan langsung oleh Admin",
              }),
            },
            include: {
              cabinet: { select: { id: true, name: true, divisionId: true } },
            },
          });

      if (shouldApproveNow) {
        await tx.consolidationCandidate.updateMany({
          where: {
            periodId: targetPeriod.id,
            idSantri: student.idSantri,
            id: { not: candidate.id },
            status: CandidateStatus.PENDING,
          },
          data: {
            status: CandidateStatus.REJECTED,
            decisionReason: `Sudah ditetapkan di ${targetCabinet.name}`,
            decidedAt: new Date(),
            decidedById: authResult.user.id,
          },
        });

        await openOfficerTenure(tx, {
          periodId: targetPeriod.id,
          positionType: OfficerPositionType.ANGGOTA,
          cabinetId: targetCabinet.id,
          cabinetName: targetCabinet.name,
          student,
          entrySource: OfficerEntrySource.PENETAPAN_LANGSUNG,
          entryNote: proposalNote || "Ditetapkan langsung oleh Admin",
          createdById: authResult.user.id,
        });
      }

      return candidate;
    });

    emitManagementEvent({
      type: "candidate_created",
      periodId: created.periodId,
      cabinetId: created.cabinetId,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const handled = handleManagementError(
      error,
      "Gagal menambahkan kandidat anggota"
    );
    return NextResponse.json(handled.body, { status: handled.status });
  }
}
