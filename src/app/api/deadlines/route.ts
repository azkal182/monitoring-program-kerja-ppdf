import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { deadlineSchema } from "@/lib/validations/deadline";
import {
  endOfJakartaMonthUtc,
  startOfJakartaMonthUtc,
} from "@/lib/timezone";
import { buildPaginatedResponse, parsePagination } from "@/lib/pagination";
import {
  getOperationalPeriod,
  requireOperationalPeriod,
} from "@/server/period-context";

const MONTH_PARAM_REGEX = /^\d{4}-\d{2}$/;

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get("month");
    const divisionParam = searchParams.get("divisionId");
    const statusParam = searchParams.get("status");
    const pagination = parsePagination(searchParams);

    const targetDate = (() => {
      if (monthParam && MONTH_PARAM_REGEX.test(monthParam)) {
        const [year, month] = monthParam.split("-").map(Number);
        return new Date(Date.UTC(year, month - 1, 1, 12));
      }
      return new Date();
    })();

    const monthStart = startOfJakartaMonthUtc(targetDate);
    const monthEnd = endOfJakartaMonthUtc(targetDate);

    const operationalPeriod = await getOperationalPeriod();
    if (!operationalPeriod) {
      if (pagination.isPaginated) {
        return NextResponse.json(
          buildPaginatedResponse([], 0, pagination.page, pagination.pageSize)
        );
      }
      return NextResponse.json([]);
    }

    const isAdmin = session.user.role === "ADMIN";
    const where: Prisma.DeadlineWhereInput = {
      periodId: operationalPeriod.id,
      dueDate: { gte: monthStart, lte: monthEnd },
      ...(isAdmin && divisionParam ? { divisionId: divisionParam } : {}),
      ...(statusParam === "completed"
        ? { completed: true }
        : statusParam === "pending"
          ? { OR: [{ completed: false }, { completed: null }] }
          : {}),
      ...(pagination.search
        ? {
            OR: [
              { title: { contains: pagination.search, mode: "insensitive" } },
              {
                description: {
                  contains: pagination.search,
                  mode: "insensitive",
                },
              },
              {
                customDivision: {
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

    if (pagination.isPaginated) {
      const [deadlines, total] = await Promise.all([
        prisma.deadline.findMany({
          where,
          include: {
            division: { select: { id: true, name: true } },
          },
          take: pagination.take,
          skip: pagination.skip,
          orderBy: [{ dueDate: "asc" }, { title: "asc" }],
        }),
        prisma.deadline.count({ where }),
      ]);

      return NextResponse.json(
        buildPaginatedResponse(
          deadlines,
          total,
          pagination.page,
          pagination.pageSize
        )
      );
    }

    const deadlines = await prisma.deadline.findMany({
      where,
      include: {
        division: { select: { id: true, name: true } },
      },
      orderBy: [{ dueDate: "asc" }, { title: "asc" }],
    });

    return NextResponse.json(deadlines);
  } catch (error) {
    console.error("Error fetching deadlines:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data deadline" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const opCheck = await requireOperationalPeriod();
    if (opCheck.error) return opCheck.error;

    const body = await request.json();
    const parsed = deadlineSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const divisionId = parsed.data.divisionId || null;

    if (divisionId) {
      const divisionExists = await prisma.division.findUnique({
        where: { id: divisionId },
        select: { id: true },
      });
      if (!divisionExists) {
        return NextResponse.json(
          { error: "Divisi tidak ditemukan" },
          { status: 400 }
        );
      }
    }

    const deadline = await prisma.deadline.create({
      data: {
        title: parsed.data.title,
        description: parsed.data.description,
        // Simpan sebagai UTC noon agar PostgreSQL DATE menyimpan tanggal yang benar
        dueDate: new Date(`${parsed.data.dueDate}T12:00:00Z`),
        divisionId,
        customDivision: parsed.data.customDivision ?? null,
        periodId: opCheck.period.id,
      },
      include: { division: { select: { id: true, name: true } } },
    });

    return NextResponse.json(deadline, { status: 201 });
  } catch (error) {
    console.error("Error creating deadline:", error);
    return NextResponse.json(
      { error: "Gagal membuat deadline" },
      { status: 500 }
    );
  }
}
