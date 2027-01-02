"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ManagementPeriodStatus,
  MonthlyOverrideStatus,
  MonthlyValidationCycleStatus,
  ReportingMethod,
  ScheduleType,
  TimingMode,
} from "@/generated/prisma/enums";
import type { MonthlyOverrideInput } from "@/lib/validations/rpk";

export interface MonthlyValidationProgram {
  id: string;
  name: string;
  mechanism: string | null;
  targetOutcome: string | null;
  scheduleType: ScheduleType;
  scheduleDays: number[];
  scheduleMonthDays: number[];
  customDates: string[];
  scheduleTime: string | null;
  reportingMethod: ReportingMethod;
  timingMode: TimingMode;
  graceMinutes: number;
  requireLiveCamera: boolean;
  targetMetricValue: number | null;
  targetMetricUnit: string | null;
  divisionId: string;
  division: { id: string; name: string };
  effectiveStatus: MonthlyOverrideStatus;
  override: {
    id: string;
    status: MonthlyOverrideStatus;
    overrideScheduleTime: string | null;
    overrideDays: number[];
    overrideMonthDays: number[];
    overrideCustomDates: string[];
    overrideTargetMetric: number | null;
    note: string | null;
    effectiveFrom: string | null;
    submittedBy: { id: string; name: string } | null;
    approvedBy: { id: string; name: string } | null;
    approvedAt: string | null;
  } | null;
}

export interface MonthlyValidationResponse {
  period: {
    id: string;
    name: string;
    status: ManagementPeriodStatus;
    isRpkRatified: boolean;
  } | null;
  year: number;
  month: number;
  today: { year: number; month: number; day: number };
  windowInfo: {
    canEdit: boolean;
    isCurrentMonth: boolean;
    isNextMonth: boolean;
    isNormalWindow: boolean;
    reason: string;
  };
  cycle: {
    id: string;
    status: MonthlyValidationCycleStatus;
    openedAt: string;
    closedAt: string | null;
    reopenedAt: string | null;
    reopenedReason: string | null;
    evaluationLockedAt: string | null;
    evaluationLockedBy: { id: string; name: string } | null;
  } | null;
  divisions: Array<{
    id: string;
    divisionId: string;
    name: string;
    headName: string | null;
  }>;
  programs: MonthlyValidationProgram[];
  summary: {
    totalPrograms: number;
    validatedCount: number;
    autoContinuedCount: number;
    continueCount: number;
    adjustedCount: number;
    pausedCount: number;
    addedIncidentalCount: number;
  };
}

async function parseError(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  throw new Error(data.error || fallback);
}

export function useMonthlyValidation(params?: {
  year?: number;
  month?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.year) qs.set("year", String(params.year));
  if (params?.month) qs.set("month", String(params.month));
  const queryStr = qs.toString();

  return useQuery<MonthlyValidationResponse>({
    queryKey: ["monthly-validation", params?.year ?? "auto", params?.month ?? "auto"],
    queryFn: async () => {
      const res = await fetch(
        `/api/monthly-validation${queryStr ? `?${queryStr}` : ""}`
      );
      if (!res.ok) return parseError(res, "Gagal memuat validasi bulanan");
      return res.json();
    },
  });
}

export function useSaveMonthlyOverride() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      payload: MonthlyOverrideInput & { year: number; month: number }
    ) => {
      const res = await fetch("/api/monthly-validation/override", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return parseError(res, "Gagal menyimpan validasi proker");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthly-validation"] });
    },
  });
}

export function useManageValidationCycle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      action: "reopen" | "close" | "sync_schedules";
      year: number;
      month: number;
      reopenedReason?: string;
    }) => {
      const res = await fetch("/api/monthly-validation/cycle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return parseError(res, "Gagal memproses siklus validasi");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthly-validation"] });
      queryClient.invalidateQueries({ queryKey: ["schedules"] });
    },
  });
}
