import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Prisma, SessionStatus } from "@/generated/prisma/client";
import { getSchedulesForDate } from "@/lib/schedule-generator";
import { getJakartaDateKey, startOfJakartaDayUtc } from "@/lib/timezone";
import { buildPaginatedResponse, parsePagination } from "@/lib/pagination";

const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (session.user.role === "ANGGOTA") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const divisionParam = searchParams.get("divisionId");
    const statusParam = searchParams.get("status");
    const pagination = parsePagination(searchParams);

    if (dateParam && !DATE_PARAM_REGEX.test(dateParam)) {
      return NextResponse.json(
        { error: "Invalid date format" },
        { status: 400 }
      );
    }

    const dateKey = dateParam ?? getJakartaDateKey(new Date());
    const divisionId =
      session.user.role === "ADMIN"
        ? (divisionParam ?? undefined)
        : (session.user.divisionId ?? undefined);

    if (!pagination.isPaginated) {
      const schedules = await getSchedulesForDate(dateKey, divisionId);
      return NextResponse.json(schedules);
    }

    const dateUtc = startOfJakartaDayUtc(dateKey);

    const statusFilter: Prisma.ScheduleInstanceWhereInput = (() => {
      if (!statusParam || statusParam === "all") return {};
      if (statusParam === "PENDING") {
        return { sessions: { none: {} } };
      }
      if (
        Object.values(SessionStatus).includes(statusParam as SessionStatus)
      ) {
        return { sessions: { some: { status: statusParam as SessionStatus } } };
      }
      return {};
    })();

    const where: Prisma.ScheduleInstanceWhereInput = {
      date: dateUtc,
      ...(divisionId && { program: { divisionId } }),
      ...statusFilter,
      ...(pagination.search
        ? {
            OR: [
              {
                program: {
                  name: { contains: pagination.search, mode: "insensitive" },
                },
              },
              {
                program: {
                  division: {
                    name: { contains: pagination.search, mode: "insensitive" },
                  },
                },
              },
              {
                sessions: {
                  some: {
                    user: {
                      name: {
                        contains: pagination.search,
                        mode: "insensitive",
                      },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [schedules, total] = await Promise.all([
      prisma.scheduleInstance.findMany({
        where,
        include: {
          program: {
            include: { division: true },
          },
          sessions: {
            include: {
              user: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: "desc" },
          },
        },
        take: pagination.take,
        skip: pagination.skip,
        orderBy: [
          { program: { scheduleTime: "asc" } },
          { program: { name: "asc" } },
        ],
      }),
      prisma.scheduleInstance.count({ where }),
    ]);

    return NextResponse.json(
      buildPaginatedResponse(
        schedules,
        total,
        pagination.page,
        pagination.pageSize
      )
    );
  } catch (error) {
    console.error("Error fetching schedules:", error);
    return NextResponse.json(
      { error: "Gagal mengambil jadwal" },
      { status: 500 }
    );
  }
}
