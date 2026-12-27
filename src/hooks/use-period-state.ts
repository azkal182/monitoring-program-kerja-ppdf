"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ManagementPeriodStatus } from "@/generated/prisma/enums";

export interface PeriodBrief {
  id: string;
  name: string;
  status: ManagementPeriodStatus;
  isRatified: boolean;
  isSubmissionLocked: boolean;
  operationalStartedAt: string | null;
  cabinetDivisionIds: string[];
}

export interface SystemPeriodStateResponse {
  operationalPeriod: PeriodBrief | null;
  preparingPeriod: PeriodBrief | null;
  hasOperational: boolean;
  canManagePrograms: boolean;
  programEditablePeriods: PeriodBrief[];
  stage: "OPERATIONAL" | "PLANNING_ONLY" | "CONSOLIDATION_ONLY" | "NO_PERIOD";
  lockTitle: string;
  lockReason: string;
  programLockTitle: string;
  programLockReason: string;
}

export function useSystemPeriodState() {
  return useQuery<SystemPeriodStateResponse>({
    queryKey: ["system-period-state"],
    queryFn: async () => {
      const res = await fetch("/api/management/period-state");
      if (!res.ok) {
        throw new Error("Gagal mengambil status periode sistem");
      }
      return res.json();
    },
    staleTime: 30_000,
  });
}

export function useStartOperationalPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (periodId: string) => {
      const res = await fetch(
        `/api/management/periods/${periodId}/start-operational`,
        {
          method: "POST",
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || "Gagal memulai operasional periode");
      }
      return res.json() as Promise<{
        period: { id: string; name: string; status: ManagementPeriodStatus };
        archivedPreviousCount: number;
        deactivatedDivisionsCount: number;
      }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
      queryClient.invalidateQueries({ queryKey: ["divisions"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["deadlines"] });
      queryClient.invalidateQueries({ queryKey: ["agendas"] });
      queryClient.invalidateQueries({ queryKey: ["monitoring"] });
    },
  });
}
