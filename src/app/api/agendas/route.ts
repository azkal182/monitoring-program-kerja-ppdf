import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { agendaSchema } from "@/lib/validations/agenda";
import { buildPaginatedResponse, parsePagination } from "@/lib/pagination";
import {
  getOperationalPeriod,
  requireOperationalPeriod,
} from "@/server/period-context";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const quarterId = searchParams.get("quarterId");
    const month = searchParams.get("month");
    const status = searchParams.get("status");
    const pagination = parsePagination(searchParams);

    const operationalPeriod = await getOperationalPeriod();
    if (!operationalPeriod) {
      if (pagination.isPaginated) {
        return NextResponse.json(
          buildPaginatedResponse([], 0, pagination.page, pagination.pageSize)
        );
      }
      return NextResponse.json([]);
    }

    const where: Prisma.AgendaWhereInput = {
      quarter: { periodId: operationalPeriod.id },
      ...(quarterId && { quarterId }),
      ...(month && month !== "all" ? { date: { contains: `-${month}-` } } : {}),
      ...(status === "completed"
        ? { completed: true }
        : status === "pending"
          ? { OR: [{ completed: false }, { completed: null }] }
          : {}),
      ...(pagination.search
        ? {
            OR: [
              { name: { contains: pagination.search, mode: "insensitive" } },
              {
                personResponsible: {
                  contains: pagination.search,
                  mode: "insensitive",
                },
              },
            ],
          }
        : {}),
    };

    if (pagination.isPaginated) {
      const [agendas, total] = await Promise.all([
        prisma.agenda.findMany({
          where,
          take: pagination.take,
          skip: pagination.skip,
          orderBy: [{ date: "asc" }, { name: "asc" }],
        }),
        prisma.agenda.count({ where }),
      ]);

      return NextResponse.json(
        buildPaginatedResponse(
          agendas,
          total,
          pagination.page,
          pagination.pageSize
        )
      );
    }

    const agendas = await prisma.agenda.findMany({
      where,
      orderBy: [{ date: "asc" }, { name: "asc" }],
    });
    return NextResponse.json(agendas);
  } catch (error) {
    console.error("Error fetching agendas:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data agenda" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const opCheck = await requireOperationalPeriod();
    if (opCheck.error) return opCheck.error;

    const body = await request.json();
    const parsed = agendaSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 },
      );
    }

    const newAgenda = await prisma.agenda.create({
      data: {
        name: parsed.data.name,
        personResponsible: parsed.data.personResponsible,
        date: parsed.data.date,
        quarterId: parsed.data.quarterId,
      },
    });

    return NextResponse.json(newAgenda, { status: 201 });
  } catch (error) {
    console.error("Error creating agenda:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 },
    );
  }
}
