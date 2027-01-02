"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  ReportingMethod,
  SessionStatus,
  TimelinessStatus,
  TimingMode,
  VerificationStatus,
} from "@/generated/prisma/enums";

export interface SessionPhoto {
  id: string;
  url: string;
  caption: string | null;
  purgedAt: string | null;
  createdAt: string;
}

export interface SessionDocument {
  id: string;
  url: string;
  filename: string;
  purgedAt: string | null;
  createdAt: string;
}

export interface ChecklistPayloadItem {
  label: string;
  checked: boolean;
}

export interface Session {
  id: string;
  status: SessionStatus;
  startedAt: string;
  submittedAt: string | null;
  issueNote: string | null;
  summaryNote?: string | null;
  followUpNote?: string | null;
  checklistPayload?: ChecklistPayloadItem[] | null;
  metricValue?: number | null;
  progressPercent?: number | null;
  timelinessStatus?: TimelinessStatus;
  lateMinutes?: number;
  lateDays?: number;
  isAutoClosed?: boolean;
  autoClosedAt?: string | null;
  verificationStatus?: VerificationStatus;
  verificationNote?: string | null;
  verifiedBy?: { id: string; name: string } | null;
  isAutoCreated: boolean;
  userId: string;
  user: { id: string; name: string };
  scheduleId: string;
  schedule: {
    id: string;
    date: string;
    program: {
      id: string;
      name: string;
      mechanism?: string | null;
      targetOutcome?: string | null;
      scheduleTime: string | null;
      requirementType: "PHOTO" | "DOCUMENT";
      minUploads: number;
      reportingMethod?: ReportingMethod;
      timingMode?: TimingMode;
      graceMinutes?: number;
      sessionDurationMinutes?: number | null;
      requireLiveCamera?: boolean;
      checklistItems?: string[] | null;
      targetMetricValue?: number | null;
      targetMetricUnit?: string | null;
      division: { id: string; name: string };
    };
  };
  photos: SessionPhoto[];
  documents: SessionDocument[];
  createdAt: string;
}

export interface ScheduleWithSession {
  id: string;
  date: string;
  program: {
    id: string;
    name: string;
    description: string | null;
    scheduleTime: string | null;
    requirementType: "PHOTO" | "DOCUMENT";
    minUploads: number;
    reportingMethod?: ReportingMethod;
    timingMode?: TimingMode;
    requireLiveCamera?: boolean;
    division: { id: string; name: string };
  };
  sessions: Session[];
}

async function fetchTodaySchedules(): Promise<ScheduleWithSession[]> {
  const res = await fetch("/api/field/today");
  if (!res.ok) throw new Error("Failed to fetch schedules");
  return res.json();
}

async function startSession(scheduleId: string): Promise<Session> {
  const res = await fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scheduleId }),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to start session");
  }
  return res.json();
}

async function autoSaveSession(data: {
  id: string;
  checklistPayload?: ChecklistPayloadItem[] | null;
  metricValue?: number | null;
  progressPercent?: number | null;
  summaryNote?: string | null;
  issueNote?: string | null;
  followUpNote?: string | null;
}): Promise<Session> {
  const { id, ...body } = data;
  const res = await fetch(`/api/sessions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || "Gagal menyimpan draft");
  }
  return res.json();
}

async function submitSession(data: {
  id: string;
  status: "COMPLETED" | "PARTIAL" | "COMPLETED_WITH_ISSUE" | "NOT_EXECUTED";
  checklistPayload?: ChecklistPayloadItem[] | null;
  metricValue?: number | null;
  progressPercent?: number | null;
  summaryNote?: string | null;
  issueNote?: string | null;
  followUpNote?: string | null;
}): Promise<Session> {
  const { id, ...body } = data;
  const res = await fetch(`/api/sessions/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.error || "Failed to submit session");
  }
  return res.json();
}

async function fetchSession(id: string): Promise<Session> {
  const res = await fetch(`/api/sessions/${id}`);
  if (!res.ok) throw new Error("Failed to fetch session");
  return res.json();
}

export function useTodaySchedules() {
  return useQuery({
    queryKey: ["field", "today"],
    queryFn: fetchTodaySchedules,
  });
}

export function useSession(id: string) {
  return useQuery({
    queryKey: ["sessions", id],
    queryFn: () => fetchSession(id),
    enabled: !!id,
  });
}

export function useStartSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startSession,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["field", "today"] });
    },
  });
}

export function useAutoSaveSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: autoSaveSession,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["sessions", variables.id] });
    },
  });
}

export function useSubmitSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: submitSession,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["field", "today"] });
      queryClient.invalidateQueries({ queryKey: ["sessions"] });
    },
  });
}
