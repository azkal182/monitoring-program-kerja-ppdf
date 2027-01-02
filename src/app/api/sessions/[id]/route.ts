import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import {
  ReportingMethod,
  SessionStatus,
  TimingMode,
} from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  reportAutoSaveSchema,
  reportSubmitSchema,
} from "@/lib/validations/rpk";
import {
  calculateTimeliness,
  getEffectiveScheduleTime,
  isMonthEvaluationLocked,
} from "@/server/reporting-timeliness";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authSession = await auth();
    if (!authSession?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const session = await prisma.session.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, username: true } },
        verifiedBy: { select: { id: true, name: true } },
        schedule: {
          include: {
            program: { include: { division: true } },
          },
        },
        photos: true,
        documents: true,
      },
    });

    if (!session) {
      return NextResponse.json(
        { error: "Sesi tidak ditemukan" },
        { status: 404 }
      );
    }

    const isAdmin = authSession.user.role === "ADMIN";
    const isOwner = session.userId === authSession.user.id;
    const sameDivision =
      session.schedule.program.divisionId === authSession.user.divisionId;

    if (!isAdmin && !sameDivision && !isOwner) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke sesi ini" },
        { status: 403 }
      );
    }

    return NextResponse.json(session);
  } catch (error) {
    console.error("Error fetching session:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data sesi" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/sessions/[id] — Auto-save draft report payload (checklist, metric, progress, notes),
 * or append optional issue/follow-up notes on an already submitted SINGLE_CHECKIN session.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authSession = await auth();
    if (!authSession?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = reportAutoSaveSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data draft tidak valid" },
        { status: 400 }
      );
    }

    const existingSession = await prisma.session.findUnique({
      where: { id },
      include: {
        schedule: { include: { program: true } },
      },
    });

    if (!existingSession) {
      return NextResponse.json(
        { error: "Sesi tidak ditemukan" },
        { status: 404 }
      );
    }

    const isAdmin = authSession.user.role === "ADMIN";
    const isOwner = existingSession.userId === authSession.user.id;
    const sameDivision =
      existingSession.schedule.program.divisionId === authSession.user.divisionId;

    if (!isAdmin && !sameDivision && !isOwner) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke sesi ini" },
        { status: 403 }
      );
    }

    const evalLocked = await isMonthEvaluationLocked(
      existingSession.schedule.program.periodId,
      existingSession.schedule.date
    );
    if (evalLocked) {
      return NextResponse.json(
        { error: "Evaluasi bulan ini sudah dikunci" },
        { status: 403 }
      );
    }

    const isSingleCheckinSubmitted =
      existingSession.schedule.program.timingMode ===
        TimingMode.SINGLE_CHECKIN &&
      existingSession.status !== SessionStatus.DRAFT;

    if (
      existingSession.status !== SessionStatus.DRAFT &&
      existingSession.status !== SessionStatus.INCOMPLETE &&
      !isSingleCheckinSubmitted
    ) {
      return NextResponse.json(
        { error: "Sesi sudah disubmit dan tidak dapat diubah" },
        { status: 400 }
      );
    }

    const updated = await prisma.session.update({
      where: { id },
      data: {
        ...(parsed.data.checklistPayload !== undefined && {
          checklistPayload: parsed.data.checklistPayload
            ? (parsed.data.checklistPayload as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        }),
        ...(parsed.data.metricValue !== undefined && {
          metricValue: parsed.data.metricValue,
        }),
        ...(parsed.data.progressPercent !== undefined && {
          progressPercent: parsed.data.progressPercent,
        }),
        ...(parsed.data.summaryNote !== undefined && {
          summaryNote: parsed.data.summaryNote,
        }),
        ...(parsed.data.issueNote !== undefined && {
          issueNote: parsed.data.issueNote,
        }),
        ...(parsed.data.followUpNote !== undefined && {
          followUpNote: parsed.data.followUpNote,
        }),
      },
      include: {
        user: { select: { id: true, name: true } },
        schedule: { include: { program: { include: { division: true } } } },
        photos: true,
        documents: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error auto-saving session:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan draft laporan" },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/sessions/[id] — Finalize / submit report with server-side timeliness calculation.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authSession = await auth();
    if (!authSession?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = reportSubmitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data laporan tidak valid" },
        { status: 400 }
      );
    }

    const existingSession = await prisma.session.findUnique({
      where: { id },
      include: {
        schedule: { include: { program: true } },
        _count: { select: { photos: true, documents: true } },
      },
    });

    if (!existingSession) {
      return NextResponse.json(
        { error: "Sesi tidak ditemukan" },
        { status: 404 }
      );
    }

    const isAdmin = authSession.user.role === "ADMIN";
    const isOwner = existingSession.userId === authSession.user.id;
    const sameDivision =
      existingSession.schedule.program.divisionId === authSession.user.divisionId;

    if (!isAdmin && !sameDivision && !isOwner) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke sesi ini" },
        { status: 403 }
      );
    }

    const evalLocked = await isMonthEvaluationLocked(
      existingSession.schedule.program.periodId,
      existingSession.schedule.date
    );
    if (evalLocked) {
      return NextResponse.json(
        { error: "Evaluasi bulan ini sudah dikunci" },
        { status: 403 }
      );
    }

    if (
      existingSession.status !== SessionStatus.DRAFT &&
      existingSession.status !== SessionStatus.INCOMPLETE
    ) {
      return NextResponse.json(
        { error: "Sesi sudah disubmit dan tidak dapat diubah" },
        { status: 400 }
      );
    }

    const program = existingSession.schedule.program;
    const isNotExecuted = parsed.data.status === SessionStatus.NOT_EXECUTED;

    // Method-aware proof validation (don't block CHECKLIST/METRIC/PROGRESS unless requireLiveCamera is true)
    if (!isNotExecuted) {
      if (program.requireLiveCamera && existingSession._count.photos < 1) {
        return NextResponse.json(
          { error: "Program ini mewajibkan minimal 1 foto dari kamera langsung" },
          { status: 400 }
        );
      }

      if (program.reportingMethod === ReportingMethod.DOCUMENTATION) {
        const proofCount =
          program.requirementType === "PHOTO"
            ? existingSession._count.photos
            : existingSession._count.documents;
        if (proofCount < program.minUploads) {
          return NextResponse.json(
            {
              error: `Minimal ${program.minUploads} ${
                program.requirementType === "PHOTO" ? "foto" : "dokumen"
              } harus diunggah`,
            },
            { status: 400 }
          );
        }
      }
    }

    const now = new Date();
    const effectiveScheduleTime = await getEffectiveScheduleTime({
      programId: program.id,
      periodId: program.periodId,
      defaultScheduleTime: program.scheduleTime,
      slotTime: existingSession.schedule.slotTime,
      scheduleDate: existingSession.schedule.date,
    });

    // For START_FINISH_AUTO, punctuality is measured from startedAt; otherwise from submittedAt (now)
    const referenceTime =
      program.timingMode === TimingMode.START_FINISH_AUTO
        ? existingSession.startedAt
        : now;

    const timeliness = calculateTimeliness({
      scheduleDate: existingSession.schedule.date,
      scheduleTime: effectiveScheduleTime,
      timingMode: program.timingMode,
      graceMinutes: program.graceMinutes,
      referenceTime,
    });

    const updatedSession = await prisma.session.update({
      where: { id },
      data: {
        status: parsed.data.status,
        submittedAt: now,
        userId: authSession.user.id,
        ...(parsed.data.checklistPayload !== undefined && {
          checklistPayload: parsed.data.checklistPayload
            ? (parsed.data.checklistPayload as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        }),
        ...(parsed.data.metricValue !== undefined && {
          metricValue: parsed.data.metricValue,
        }),
        ...(parsed.data.progressPercent !== undefined && {
          progressPercent: parsed.data.progressPercent,
        }),
        ...(parsed.data.summaryNote !== undefined && {
          summaryNote: parsed.data.summaryNote,
        }),
        ...(parsed.data.issueNote !== undefined && {
          issueNote: parsed.data.issueNote,
        }),
        ...(parsed.data.followUpNote !== undefined && {
          followUpNote: parsed.data.followUpNote,
        }),
        timelinessStatus: timeliness.timelinessStatus,
        lateMinutes: timeliness.lateMinutes,
        lateDays: timeliness.lateDays,
        isAutoClosed: false,
      },
      include: {
        user: { select: { id: true, name: true } },
        verifiedBy: { select: { id: true, name: true } },
        schedule: { include: { program: { include: { division: true } } } },
        photos: true,
        documents: true,
      },
    });

    return NextResponse.json(updatedSession);
  } catch (error) {
    console.error("Error updating session:", error);
    return NextResponse.json(
      { error: "Gagal mengirim laporan sesi" },
      { status: 500 }
    );
  }
}
