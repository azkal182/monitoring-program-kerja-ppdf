"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ManagementPeriodStatus,
  ProgramRequirementType,
  ReportingMethod,
  RpkApprovalStatus,
  ScheduleType,
  TimingMode,
} from "@/generated/prisma/enums";
import type { RpkDraftInput, RpkReviewInput } from "@/lib/validations/rpk";

export interface ScheduleSlotItem {
  label?: string;
  time: string;
}

export interface RpkPeriodBrief {
  id: string;
  name: string;
  status: ManagementPeriodStatus;
  isActive: boolean;
  isRatified: boolean;
  isRpkSubmissionLocked: boolean;
  isRpkRatified: boolean;
  rpkRatifiedAt: string | null;
  rpkRatificationNote: string | null;
  rpkRatifiedBy: { id: string; name: string } | null;
}

export interface RpkCabinetSummary {
  cabinetId: string;
  divisionId: string;
  name: string;
  headName: string | null;
  total: number;
  approved: number;
  pending: number;
  revisionNeeded: number;
  rejected: number;
  meetsMinimum: boolean;
  byCategory: Record<ScheduleType, number>;
}

export interface RpkProgramItem {
  id: string;
  name: string;
  description: string | null;
  mechanism: string | null;
  targetOutcome: string | null;
  scheduleType: ScheduleType;
  scheduleDays: number[];
  scheduleMonthDays: number[];
  customDates: string[];
  scheduleTime: string | null;
  scheduleSlots: ScheduleSlotItem[] | null;
  requirementType: ProgramRequirementType;
  minUploads: number;
  reportingMethod: ReportingMethod;
  reportingConfigured: boolean;
  timingMode: TimingMode;
  graceMinutes: number;
  sessionDurationMinutes: number | null;
  requireLiveCamera: boolean;
  checklistItems: string[] | null;
  targetMetricValue: number | null;
  targetMetricUnit: string | null;
  rpkStatus: RpkApprovalStatus;
  rpkReviewNote: string | null;
  rpkDecidedAt: string | null;
  isActive: boolean;
  divisionId: string;
  division: { id: string; name: string };
  rpkSubmittedBy: { id: string; name: string } | null;
  rpkDecidedBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface RpkWorkspaceResponse {
  periods: RpkPeriodBrief[];
  period: RpkPeriodBrief | null;
  cabinets: RpkCabinetSummary[];
  programs: RpkProgramItem[];
  summary: {
    totalCabinets: number;
    cabinetsReady: number;
    totalPrograms: number;
    approvedCount: number;
    pendingCount: number;
    revisionCount: number;
    rejectedCount: number;
    canRatify: boolean;
    blockers: string[];
  };
}

async function parseError(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  throw new Error(data.error || fallback);
}

export function useRpkWorkspace(periodId?: string | null) {
  return useQuery<RpkWorkspaceResponse>({
    queryKey: ["rpk-workspace", periodId ?? "auto"],
    queryFn: async () => {
      const qs = periodId ? `?periodId=${encodeURIComponent(periodId)}` : "";
      const res = await fetch(`/api/rpk${qs}`);
      if (!res.ok) return parseError(res, "Gagal memuat data RPK");
      return res.json();
    },
  });
}

export function useCreateRpkProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: RpkDraftInput & { periodId: string }) => {
      const res = await fetch("/api/rpk/programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return parseError(res, "Gagal menyimpan usulan RPK");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
    },
  });
}

export function useUpdateRpkProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...payload
    }: RpkDraftInput & { id: string }) => {
      const res = await fetch(`/api/rpk/programs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return parseError(res, "Gagal memperbarui usulan RPK");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
    },
  });
}

export function useDeleteRpkProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/rpk/programs/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) return parseError(res, "Gagal menghapus usulan RPK");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
    },
  });
}

export function useReviewRpkProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...payload
    }: RpkReviewInput & { id: string }) => {
      const res = await fetch(`/api/rpk/programs/${id}/review`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return parseError(res, "Gagal menyimpan keputusan RPK");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
      queryClient.invalidateQueries({ queryKey: ["programs"] });
    },
  });
}

export function useToggleRpkLock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      isRpkSubmissionLocked,
    }: {
      periodId: string;
      isRpkSubmissionLocked: boolean;
    }) => {
      const res = await fetch(`/api/rpk/periods/${periodId}/lock`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isRpkSubmissionLocked }),
      });
      if (!res.ok) return parseError(res, "Gagal mengubah kunci setoran RPK");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
    },
  });
}

export function useRatifyRpk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      rpkRatificationNote,
    }: {
      periodId: string;
      rpkRatificationNote?: string;
    }) => {
      const res = await fetch(`/api/rpk/periods/${periodId}/ratify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rpkRatificationNote }),
      });
      if (!res.ok) return parseError(res, "Gagal mengesahkan RPK");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
    },
  });
}

export function useUnratifyRpk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (periodId: string) => {
      const res = await fetch(`/api/rpk/periods/${periodId}/ratify`, {
        method: "DELETE",
      });
      if (!res.ok) return parseError(res, "Gagal membuka revisi RPK");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rpk-workspace"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
    },
  });
}
