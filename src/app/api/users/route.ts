import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import type { Prisma, Role } from "@/generated/prisma/client";
import { userSchema } from "@/lib/validations/user";
import { hash } from "bcryptjs";
import { buildPaginatedResponse, parsePagination } from "@/lib/pagination";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const divisionId = searchParams.get("divisionId");
    const role = searchParams.get("role");
    const pagination = parsePagination(searchParams);

    const where: Prisma.UserWhereInput = {
      ...(divisionId && { divisionId }),
      ...(role && { role: role as Role }),
      ...(pagination.search
        ? {
            OR: [
              { name: { contains: pagination.search, mode: "insensitive" } },
              {
                username: {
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

    const selectFields = {
      id: true,
      name: true,
      username: true,
      role: true,
      telegramId: true,
      divisionId: true,
      division: { select: { id: true, name: true } },
      createdAt: true,
      updatedAt: true,
    } as const;

    if (pagination.isPaginated) {
      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          select: selectFields,
          take: pagination.take,
          skip: pagination.skip,
          orderBy: [{ role: "asc" }, { name: "asc" }],
        }),
        prisma.user.count({ where }),
      ]);

      return NextResponse.json(
        buildPaginatedResponse(
          users,
          total,
          pagination.page,
          pagination.pageSize
        )
      );
    }

    const users = await prisma.user.findMany({
      where,
      select: selectFields,
      ...(typeof pagination.take === "number" && pagination.take > 0
        ? { take: pagination.take }
        : {}),
      ...(typeof pagination.skip === "number" && pagination.skip > 0
        ? { skip: pagination.skip }
        : {}),
      orderBy: [{ role: "asc" }, { name: "asc" }],
    });

    return NextResponse.json(users);
  } catch (error) {
    console.error("Error fetching users:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data pengguna" },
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

    const body = await request.json();
    const parsed = userSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const { password, ...data } = parsed.data;

    const existing = await prisma.user.findUnique({
      where: { username: data.username },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Username sudah terdaftar" },
        { status: 400 }
      );
    }

    if (!password) {
      return NextResponse.json(
        { error: "Password wajib diisi" },
        { status: 400 }
      );
    }

    const hashedPassword = await hash(password, 12);

    const user = await prisma.user.create({
      data: {
        ...data,
        password: hashedPassword,
      },
      include: {
        division: { select: { id: true, name: true } },
      },
    });

    const sanitizedUser = {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      telegramId: user.telegramId,
      divisionId: user.divisionId,
      division: user.division,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
    return NextResponse.json(sanitizedUser, { status: 201 });
  } catch (error) {
    console.error("Error creating user:", error);
    return NextResponse.json(
      { error: "Gagal membuat pengguna" },
      { status: 500 }
    );
  }
}
