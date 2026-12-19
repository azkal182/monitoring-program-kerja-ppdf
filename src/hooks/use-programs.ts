"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PaginatedResponse } from "@/lib/pagination";
import type { Program, ProgramInput, FetchProgramsParams } from "@/types/program";

export type { Program, ProgramInput, FetchProgramsParams, RequirementType } from "@/types/program";

async function fetchPrograms(params?: FetchProgramsParams): Promise<Program[]> {
  const searchParams = new URLSearchParams();
  if (params?.divisionId) searchParams.set("divisionId", params.divisionId);
  if (params?.isActive !== undefined)
    searchParams.set("isActive", String(params.isActive));
  if (typeof params?.limit === "number")
    searchParams.set("limit", String(params.limit));
  if (typeof params?.offset === "number")
    searchParams.set("offset", String(params.offset));
  if (params?.scheduleTypes?.length)
    searchParams.set("scheduleTypes", params.scheduleTypes.join(","));

  const res = await fetch(`/api/programs?${searchParams}`);
  if (!res.ok) throw new Error("Failed to fetch programs");
  return res.json();
}

async function fetchPaginatedPrograms(
  params?: FetchProgramsParams
): Promise<PaginatedResponse<Program>> {
  const searchParams = new URLSearchParams();
  searchParams.set("paginated", "true");
  searchParams.set("page", String(params?.page ?? 1));
  searchParams.set("pageSize", String(params?.pageSize ?? 10));
  if (params?.divisionId) searchParams.set("divisionId", params.divisionId);
  if (params?.isActive !== undefined)
    searchParams.set("isActive", String(params.isActive));
  if (params?.scheduleTypes?.length)
    searchParams.set("scheduleTypes", params.scheduleTypes.join(","));
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());

  const res = await fetch(`/api/programs?${searchParams.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch programs");
  return res.json();
}

async function fetchProgram(id: string): Promise<Program> {
  const res = await fetch(`/api/programs/${id}`);
  if (!res.ok) throw new Error("Failed to fetch program");
  return res.json();
}

async function createProgram(data: ProgramInput): Promise<Program> {
  const res = await fetch("/api/programs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to create program");
  }
  return res.json();
}

async function updateProgram({
  id,
  ...data
}: ProgramInput & { id: string }): Promise<Program> {
  const res = await fetch(`/api/programs/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to update program");
  }
  return res.json();
}

async function deleteProgram(id: string): Promise<void> {
  const res = await fetch(`/api/programs/${id}`, { method: "DELETE" });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to delete program");
  }
}

export function usePrograms(params?: FetchProgramsParams) {
  return useQuery({
    queryKey: ["programs", params],
    queryFn: () => fetchPrograms(params),
  });
}

export function usePaginatedPrograms(params?: FetchProgramsParams) {
  return useQuery({
    queryKey: ["programs", "paginated", params],
    queryFn: () => fetchPaginatedPrograms(params),
    placeholderData: (prev) => prev,
  });
}

export function useProgram(id: string) {
  return useQuery({
    queryKey: ["programs", id],
    queryFn: () => fetchProgram(id),
    enabled: !!id,
  });
}

export function useCreateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createProgram,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
    },
  });
}

export function useUpdateProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateProgram,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
    },
  });
}

export function useDeleteProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteProgram,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
    },
  });
}
