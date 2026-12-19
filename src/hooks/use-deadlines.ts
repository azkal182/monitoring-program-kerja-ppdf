"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PaginatedResponse } from "@/lib/pagination";

export interface Deadline {
  id: string;
  title: string;
  description: string | null;
  dueDate: string;
  completed?: boolean | null;
  divisionId: string | null;
  customDivision: string | null;
  division?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeadlineInput {
  title: string;
  description?: string;
  dueDate: string; // yyyy-mm-dd
  divisionId?: string | null;
  customDivision?: string | null;
}

interface FetchDeadlinesParams {
  month?: string; // yyyy-mm
  divisionId?: string;
  status?: "all" | "completed" | "pending";
  search?: string;
  page?: number;
  pageSize?: number;
}

async function fetchDeadlines(
  params?: FetchDeadlinesParams
): Promise<Deadline[]> {
  const searchParams = new URLSearchParams();
  if (params?.month) searchParams.set("month", params.month);
  if (params?.divisionId) searchParams.set("divisionId", params.divisionId);

  const query = searchParams.toString();
  const res = await fetch(`/api/deadlines${query ? `?${query}` : ""}`);
  if (!res.ok) throw new Error("Failed to fetch deadlines");
  return res.json();
}

async function fetchPaginatedDeadlines(
  params?: FetchDeadlinesParams
): Promise<PaginatedResponse<Deadline>> {
  const searchParams = new URLSearchParams();
  searchParams.set("paginated", "true");
  searchParams.set("page", String(params?.page ?? 1));
  searchParams.set("pageSize", String(params?.pageSize ?? 10));
  if (params?.month) searchParams.set("month", params.month);
  if (params?.divisionId) searchParams.set("divisionId", params.divisionId);
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());

  const res = await fetch(`/api/deadlines?${searchParams.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch deadlines");
  return res.json();
}

async function createDeadline(data: DeadlineInput): Promise<Deadline> {
  const res = await fetch("/api/deadlines", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to create deadline");
  }
  return res.json();
}

async function updateDeadline({ id, ...data }: DeadlineInput & { id: string }) {
  const res = await fetch(`/api/deadlines/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to update deadline");
  }
  return res.json();
}

async function deleteDeadline(id: string): Promise<void> {
  const res = await fetch(`/api/deadlines/${id}`, { method: "DELETE" });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to delete deadline");
  }
}

export function useDeadlines(params?: FetchDeadlinesParams) {
  return useQuery({
    queryKey: ["deadlines", params],
    queryFn: () => fetchDeadlines(params),
  });
}

export function usePaginatedDeadlines(params?: FetchDeadlinesParams) {
  return useQuery({
    queryKey: ["deadlines", "paginated", params],
    queryFn: () => fetchPaginatedDeadlines(params),
    placeholderData: (prev) => prev,
  });
}

export function useCreateDeadline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createDeadline,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deadlines"] });
    },
  });
}

export function useUpdateDeadline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateDeadline,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deadlines"] });
    },
  });
}

export function useDeleteDeadline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteDeadline,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deadlines"] });
    },
  });
}

export function useMarkDeadlineDone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/deadlines/${id}/done`, {
        method: "PATCH",
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to update status");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deadlines"] });
    },
  });
}
