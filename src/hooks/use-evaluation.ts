"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ManagementPeriodStatus,
  ReportingMethod,
  SessionStatus,
  TimelinessStatus,
  VerificationStatus,
} from "@/generated/prisma/enums";

export interface EvaluationDivisionRow {
  divisionId: string;
  divisionName: string;
  totalSchedules: number;
  executedValid: number;
  executionRate: number;
  timedSessions: number;
  onTimeCount: number;
  punctualityRate: number;
  lateCount: number;
  totalLateMinutes: number;
  avgLateMinutes: number;
  totalLateDays: number;
  targetAchievementRate: number;
  verifiedCount: number;
  invalidCount: number;
  issueCount: number;
}

export interface EvaluationSessionItem {
  sessionId: string;
  scheduleDate: string;
  programId: string;
  programName: string;
  divisionId: string;
  divisionName: string;
  reportingMethod: ReportingMethod;
  status: SessionStatus;
  timelinessStatus: TimelinessStatus;
  lateMinutes: number;
  lateDays: number;
  isAutoClosed: boolean;
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  verifiedByName: string | null;
  reporterName: string;
  summaryNote: string | null;
  issueNote: string | null;
  followUpNote: string | null;
  targetScore: number;
  photosCount: number;
  documentsCount: number;
}

export interface MonthlyEvaluationResponse {
  period: {
    id: string;
    name: string;
    status: ManagementPeriodStatus;
  } | null;
  year: number;
  month: number;
  evaluationLockedAt: string | null;
  evaluationLockedBy: { id: string; name: string } | null;
  overall: {
    totalSchedules: number;
    executedValid: number;
    executionRate: number;
    punctualityRate: number;
    lateCount: number;
    avgLateMinutes: number;
    targetAchievementRate: number;
    verifiedCount: number;
    invalidCount: number;
    issueCount: number;
  };
  divisions: EvaluationDivisionRow[];
  sessions: EvaluationSessionItem[];
}

async function parseError(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}));
  throw new Error(data.error || fallback);
}

export function useMonthlyEvaluation(params?: {
  year?: number;
  month?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.year) qs.set("year", String(params.year));
  if (params?.month) qs.set("month", String(params.month));
  const queryStr = qs.toString();

  return useQuery<MonthlyEvaluationResponse>({
    queryKey: [
      "monthly-evaluation",
      params?.year ?? "auto",
      params?.month ?? "auto",
    ],
    queryFn: async () => {
      const res = await fetch(
        `/api/evaluation${queryStr ? `?${queryStr}` : ""}`
      );
      if (!res.ok) return parseError(res, "Gagal memuat evaluasi bulanan");
      return res.json();
    },
  });
}

export function useLockMonthlyEvaluation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      year: number;
      month: number;
      lock: boolean;
    }) => {
      const res = await fetch("/api/evaluation/lock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return parseError(res, "Gagal mengubah status tutup buku");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthly-evaluation"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-validation"] });
    },
  });
}

export function useVerifySession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      sessionId: string;
      verificationStatus: VerificationStatus;
      verificationNote?: string | null;
    }) => {
      const { sessionId, ...body } = payload;
      const res = await fetch(`/api/sessions/${sessionId}/verify`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return parseError(res, "Gagal menyimpan hasil verifikasi");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monthly-evaluation"] });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
  });
}
