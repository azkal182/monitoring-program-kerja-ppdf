import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Prisma, ScheduleType } from "@/generated/prisma/client";
import { programSchema } from "@/lib/validations/program";
import { startOfJakartaDayUtc } from "@/lib/timezone";
import { buildPaginatedResponse, parsePagination } from "@/lib/pagination";
import { getSystemPeriodState } from "@/server/period-context";

const VALID_SCHEDULE_TYPES = new Set<string>(Object.values(ScheduleType));

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const divisionId = searchParams.get("divisionId");
    const periodIdParam = searchParams.get("periodId");
    const isActive = searchParams.get("isActive");
    const scheduleTypesStr = searchParams.get("scheduleTypes");
    const scheduleTypes = scheduleTypesStr
      ? scheduleTypesStr
          .split(",")
          .filter((t): t is ScheduleType => VALID_SCHEDULE_TYPES.has(t))
      : null;
    const pagination = parsePagination(searchParams);

    const periodState = await getSystemPeriodState();
    const defaultPeriodId =
      periodState.operationalPeriod?.id ??
      (periodState.preparingPeriod?.status === "PLANNING"
        ? periodState.preparingPeriod.id
        : null);
    const targetPeriodId = periodIdParam || defaultPeriodId;

    if (!targetPeriodId) {
      if (pagination.isPaginated) {
        return NextResponse.json(
          buildPaginatedResponse([], 0, pagination.page, pagination.pageSize)
        );
      }
      return NextResponse.json([]);
    }

    // Non-admin users can only see their division's programs
    const userDivisionId =
      session.user.role !== "ADMIN" ? session.user.divisionId : null;

    const where: Prisma.ProgramWhereInput = {
      periodId: targetPeriodId,
      ...(divisionId && { divisionId }),
      ...(userDivisionId && { divisionId: userDivisionId }),
      ...(isActive !== null && { isActive: isActive === "true" }),
      ...(scheduleTypes &&
        scheduleTypes.length > 0 && {
          scheduleType: { in: scheduleTypes },
        }),
      ...(pagination.search
        ? {
            OR: [
              { name: { contains: pagination.search, mode: "insensitive" } },
              {
                description: {
                  contains: pagination.search,
                  mode: "insensitive",
                },
              },
              {
                division: {
                  name: { contains: pagination.search, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.ProgramOrderByWithRelationInput[] = [
      { scheduleType: "asc" },
      { division: { name: "asc" } },
      { name: "asc" },
    ];

    if (pagination.isPaginated) {
      const [programs, total] = await Promise.all([
        prisma.program.findMany({
          where,
          include: {
            division: { select: { id: true, name: true } },
            _count: { select: { schedules: true } },
          },
          take: pagination.take,
          skip: pagination.skip,
          orderBy,
        }),
        prisma.program.count({ where }),
      ]);

      return NextResponse.json(
        buildPaginatedResponse(
          programs,
          total,
          pagination.page,
          pagination.pageSize
        )
      );
    }

    const programs = await prisma.program.findMany({
      where,
      include: {
        division: { select: { id: true, name: true } },
        _count: { select: { schedules: true } },
      },
      ...(typeof pagination.take === "number" && pagination.take > 0
        ? { take: pagination.take }
        : {}),
      ...(typeof pagination.skip === "number" && pagination.skip > 0
        ? { skip: pagination.skip }
        : {}),
      orderBy,
    });

    return NextResponse.json(programs);
  } catch (error) {
    console.error("Error fetching programs:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data program" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const canManagePrograms =
      session?.user?.role === "ADMIN" || session?.user?.role === "KOORDINATOR";

    if (!session?.user || !canManagePrograms) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = programSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const periodState = await getSystemPeriodState();
    const requestedPeriodId =
      typeof body?.periodId === "string" && body.periodId.trim()
        ? body.periodId.trim()
        : null;

    const editablePeriod = requestedPeriodId
      ? periodState.programEditablePeriods.find(
          (p) => p.id === requestedPeriodId
        )
      : (periodState.operationalPeriod ??
        (periodState.preparingPeriod?.status === "PLANNING"
          ? periodState.preparingPeriod
          : null));

    if (!editablePeriod) {
      return NextResponse.json(
        {
          error:
            periodState.programLockReason ||
            "Program kerja hanya dapat ditambahkan pada periode Raker (PLANNING) atau Operasional.",
          code: "PROGRAM_LOCKED",
        },
        { status: 423 }
      );
    }

    if (
      session.user.role === "KOORDINATOR" &&
      (!session.user.divisionId || parsed.data.divisionId !== session.user.divisionId)
    ) {
      return NextResponse.json(
        { error: "Koordinator hanya dapat membuat program untuk divisinya sendiri" },
        { status: 403 }
      );
    }

    const program = await prisma.program.create({
      data: {
        ...parsed.data,
        periodId: editablePeriod.id,
        customDates: parsed.data.customDates.map((date) =>
          startOfJakartaDayUtc(date)
        ),
      },
      include: {
        division: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json(program, { status: 201 });
  } catch (error) {
    console.error("Error creating program:", error);
    return NextResponse.json(
      { error: "Gagal membuat program" },
      { status: 500 }
    );
  }
}
