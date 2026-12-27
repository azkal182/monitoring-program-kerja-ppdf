import { Role } from "@/generated/prisma/enums";
import prisma from "@/lib/prisma";

export interface DivisionAccountCoverage {
  totalActiveDivisions: number;
  divisionsWithoutCoordinator: { id: string; name: string }[];
  divisionsWithoutAnyAccount: { id: string; name: string }[];
}

export async function getDivisionAccountCoverage(): Promise<DivisionAccountCoverage> {
  const activeDivisions = await prisma.division.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      users: {
        select: {
          id: true,
          role: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });

  const divisionsWithoutCoordinator: { id: string; name: string }[] = [];
  const divisionsWithoutAnyAccount: { id: string; name: string }[] = [];

  for (const div of activeDivisions) {
    if (div.users.length === 0) {
      divisionsWithoutAnyAccount.push({ id: div.id, name: div.name });
    }
    const hasCoordinator = div.users.some((u) => u.role === Role.KOORDINATOR);
    if (!hasCoordinator) {
      divisionsWithoutCoordinator.push({ id: div.id, name: div.name });
    }
  }

  return {
    totalActiveDivisions: activeDivisions.length,
    divisionsWithoutCoordinator,
    divisionsWithoutAnyAccount,
  };
}
