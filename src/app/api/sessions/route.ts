import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { ReportingMethod, TimingMode } from "@/generated/prisma/enums";
import { sessionStartSchema } from "@/lib/validations/session";
import { parsePagination } from "@/lib/pagination";
import { APP_TIME_ZONE, getJakartaDateKey } from "@/lib/timezone";
import { requireOperationalPeriod } from "@/server/period-context";
import {
  calculateTimeliness,
  getEffectiveScheduleTime,
  isMonthEvaluationLocked,
} from "@/server/reporting-timeliness";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const opCheck = await requireOperationalPeriod();
    if (opCheck.error) return opCheck.error;

    const { searchParams } = new URL(request.url);
    const scheduleId = searchParams.get("scheduleId");
    const userId = searchParams.get("userId");
    const { take, skip } = parsePagination(searchParams);
    const isAdmin = session.user.role === "ADMIN";

    if (!isAdmin && userId && userId !== session.user.id) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke data ini" },
        { status: 403 },
      );
    }

    const scopedUserId = isAdmin ? (userId ?? undefined) : session.user.id;

    const sessions = await prisma.session.findMany({
      where: {
        ...(scheduleId && { scheduleId }),
        ...(scopedUserId && { userId: scopedUserId }),
      },
      include: {
        user: { select: { id: true, name: true, username: true } },
        schedule: {
          include: {
            program: { include: { division: true } },
          },
        },
        photos: true,
      },
      ...(typeof take === "number" && take > 0 ? { take } : {}),
      ...(typeof skip === "number" && skip > 0 ? { skip } : {}),
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(sessions);
  } catch (error) {
    console.error("Error fetching sessions:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data sesi" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const opCheck = await requireOperationalPeriod();
    if (opCheck.error) return opCheck.error;

    const body = await request.json();
    const parsed = sessionStartSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 },
      );
    }

    const { scheduleId } = parsed.data;

    // Check if schedule exists
    const scheduleInstance = await prisma.scheduleInstance.findUnique({
      where: { id: scheduleId },
      include: { program: true },
    });

    if (!scheduleInstance) {
      return NextResponse.json(
        { error: "Jadwal tidak ditemukan" },
        { status: 404 },
      );
    }

    if (scheduleInstance.program.periodId !== opCheck.period.id) {
      return NextResponse.json(
        {
          error:
            "Jadwal ini bukan milik periode operasional yang sedang berjalan.",
        },
        { status: 403 },
      );
    }

    if (
      session.user.role !== "ADMIN" &&
      scheduleInstance.program.divisionId !== session.user.divisionId
    ) {
      return NextResponse.json(
        { error: "Anda tidak memiliki akses ke jadwal ini" },
        { status: 403 },
      );
    }

    const evalLocked = await isMonthEvaluationLocked(
      scheduleInstance.program.periodId,
      scheduleInstance.date
    );
    if (evalLocked) {
      return NextResponse.json(
        {
          error:
            "Evaluasi bulan ini sudah dikunci sehingga laporan baru tidak dapat dibuat.",
        },
        { status: 403 }
      );
    }

    const effectiveScheduleTime = await getEffectiveScheduleTime({
      programId: scheduleInstance.program.id,
      periodId: scheduleInstance.program.periodId,
      defaultScheduleTime: scheduleInstance.program.scheduleTime,
      slotTime: scheduleInstance.slotTime,
      scheduleDate: scheduleInstance.date,
    });

    const now = new Date();
    const isSameDay =
      getJakartaDateKey(now) === getJakartaDateKey(scheduleInstance.date);

    // Validate early start (allow starting 30 minutes before) for clock-based modes on the same day
    if (
      isSameDay &&
      effectiveScheduleTime &&
      (scheduleInstance.program.timingMode === TimingMode.SINGLE_CHECKIN ||
        scheduleInstance.program.timingMode === TimingMode.START_FINISH_AUTO ||
        scheduleInstance.program.timingMode === TimingMode.DEADLINE_TIME)
    ) {
      const [hours, minutes] = effectiveScheduleTime.split(":").map(Number);

      const jakartaTime = new Date(
        now.toLocaleString("en-US", { timeZone: APP_TIME_ZONE }),
      );

      const scheduledDateTime = new Date(jakartaTime);
      scheduledDateTime.setHours(hours, minutes, 0, 0);

      const diffMinutes =
        (scheduledDateTime.getTime() - jakartaTime.getTime()) / 60000;

      if (diffMinutes > 30) {
        const earliestTime = new Date(scheduledDateTime);
        earliestTime.setMinutes(earliestTime.getMinutes() - 30);
        const earliestTimeStr = earliestTime.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: APP_TIME_ZONE,
        });

        return NextResponse.json(
          {
            error: `Sesi hanya bisa dimulai mulai jam ${earliestTimeStr} (30 menit sebelum jadwal ${effectiveScheduleTime})`,
            scheduleTime: effectiveScheduleTime,
            earliestTime: earliestTimeStr,
          },
          { status: 400 },
        );
      }
    }

    // Only allow one session per schedule
    const existingSession = await prisma.session.findFirst({
      where: { scheduleId },
      include: { user: { select: { id: true, name: true } } },
    });

    if (existingSession) {
      return NextResponse.json(
        {
          error: "Sesi untuk jadwal ini sudah dibuat",
          session: existingSession,
        },
        { status: 400 },
      );
    }

    // Pre-populate checklist payload from RPK checklist items
    const initialChecklist =
      scheduleInstance.program.reportingMethod === ReportingMethod.CHECKLIST &&
      Array.isArray(scheduleInstance.program.checklistItems)
        ? (scheduleInstance.program.checklistItems as string[]).map((label) => ({
            label: String(label),
            checked: false,
          }))
        : null;

    // Initial timeliness recorded against startedAt (locks punctuality for START_FINISH_AUTO)
    const initialTimeliness = calculateTimeliness({
      scheduleDate: scheduleInstance.date,
      scheduleTime: effectiveScheduleTime,
      timingMode: scheduleInstance.program.timingMode,
      graceMinutes: scheduleInstance.program.graceMinutes,
      referenceTime: now,
    });

    // Create new session
    try {
      const newSession = await prisma.session.create({
        data: {
          scheduleId,
          userId: session.user.id,
          status: "DRAFT",
          startedAt: now,
          checklistPayload: initialChecklist
            ? (initialChecklist as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          timelinessStatus: initialTimeliness.timelinessStatus,
          lateMinutes: initialTimeliness.lateMinutes,
          lateDays: initialTimeliness.lateDays,
        },
        include: {
          user: { select: { id: true, name: true } },
          schedule: {
            include: {
              program: true,
            },
          },
          photos: true,
          documents: true,
        },
      });

      return NextResponse.json(newSession, { status: 201 });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existing = await prisma.session.findFirst({
          where: { scheduleId },
          include: {
            user: { select: { id: true, name: true } },
            schedule: { include: { program: true } },
            photos: true,
          },
        });

        if (existing) {
          return NextResponse.json(
            { error: "Sesi untuk jadwal ini sudah dibuat", session: existing },
            { status: 400 },
          );
        }
      }

      throw error;
    }
  } catch (error) {
    console.error("Error creating session:", error);
    return NextResponse.json({ error: "Gagal memulai sesi" }, { status: 500 });
  }
}
