"use client";

import { useQuery } from "@tanstack/react-query";
import type { PaginatedResponse } from "@/lib/pagination";

export interface ScheduleSummarySession {
  id: string;
  status: "DRAFT" | "COMPLETED" | "COMPLETED_WITH_ISSUE" | "NOT_EXECUTED";
  userId: string;
  user: { id: string; name: string } | null;
}

export interface ScheduleSummary {
  id: string;
  date: string;
  program: {
    id: string;
    name: string;
    description: string | null;
    scheduleTime: string | null;
    requirementType: "PHOTO" | "DOCUMENT";
    minUploads: number;
    division: { id: string; name: string };
  };
  sessions: ScheduleSummarySession[];
}

interface FetchSchedulesParams {
  date: string;
  divisionId?: string;
  status?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

async function fetchSchedules(params: FetchSchedulesParams): Promise<ScheduleSummary[]> {
  const searchParams = new URLSearchParams();
  if (params.date) searchParams.set("date", params.date);
  if (params.divisionId) searchParams.set("divisionId", params.divisionId);

  const res = await fetch(`/api/schedules?${searchParams.toString()}`);
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.error || "Failed to fetch schedules");
  }
  return res.json();
}

async function fetchPaginatedSchedules(
  params: FetchSchedulesParams
): Promise<PaginatedResponse<ScheduleSummary>> {
  const searchParams = new URLSearchParams();
  searchParams.set("paginated", "true");
  searchParams.set("page", String(params.page ?? 1));
  searchParams.set("pageSize", String(params.pageSize ?? 10));
  if (params.date) searchParams.set("date", params.date);
  if (params.divisionId) searchParams.set("divisionId", params.divisionId);
  if (params.status && params.status !== "all")
    searchParams.set("status", params.status);
  if (params.search?.trim()) searchParams.set("search", params.search.trim());

  const res = await fetch(`/api/schedules?${searchParams.toString()}`);
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.error || "Failed to fetch schedules");
  }
  return res.json();
}

export function useSchedules(date: string, divisionId?: string) {
  return useQuery({
    queryKey: ["schedules", date, divisionId],
    queryFn: () => fetchSchedules({ date, divisionId }),
    enabled: Boolean(date),
  });
}

export function usePaginatedSchedules(params: FetchSchedulesParams) {
  return useQuery({
    queryKey: ["schedules", "paginated", params],
    queryFn: () => fetchPaginatedSchedules(params),
    enabled: Boolean(params.date),
    placeholderData: (prev) => prev,
  });
}
