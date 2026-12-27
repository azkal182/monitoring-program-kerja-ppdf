"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PaginatedResponse } from "@/lib/pagination";

export interface Division {
  id: string;
  name: string;
  description: string | null;
  phoneNumber: string | null;
  isActive: boolean;
  defaultHasMembers: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    users: number;
    programs: number;
    periodCabinets?: number;
  };
}

export interface DivisionMember {
  id: string;
  name: string;
  username: string;
  role: "ADMIN" | "KOORDINATOR" | "ANGGOTA";
}

export interface DivisionProgram {
  id: string;
  name: string;
  description: string | null;
  scheduleType: "DAILY" | "WEEKLY" | "MONTHLY" | "CUSTOM";
  scheduleDays: number[];
  scheduleMonthDays: number[];
  customDates: string[];
  scheduleTime: string | null;
  requirementType: "PHOTO" | "DOCUMENT";
  minUploads: number;
  isActive: boolean;
}

export interface DivisionDetail extends Division {
  users: DivisionMember[];
  programs: DivisionProgram[];
}

export interface DivisionInput {
  name: string;
  description?: string;
  phoneNumber?: string;
  isActive?: boolean;
  defaultHasMembers?: boolean;
}

interface FetchDivisionsParams {
  limit?: number;
  offset?: number;
  activeOnly?: boolean;
  status?: "all" | "active" | "archived";
  search?: string;
  page?: number;
  pageSize?: number;
}

async function fetchDivisions(params?: FetchDivisionsParams): Promise<Division[]> {
  const searchParams = new URLSearchParams();
  if (typeof params?.limit === "number")
    searchParams.set("limit", String(params.limit));
  if (typeof params?.offset === "number")
    searchParams.set("offset", String(params.offset));
  if (params?.activeOnly) searchParams.set("activeOnly", "true");
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  if (params?.search) searchParams.set("search", params.search);

  const query = searchParams.toString();
  const res = await fetch(`/api/divisions${query ? `?${query}` : ""}`);
  if (!res.ok) throw new Error("Failed to fetch divisions");
  return res.json();
}

async function fetchPaginatedDivisions(
  params?: FetchDivisionsParams
): Promise<PaginatedResponse<Division>> {
  const searchParams = new URLSearchParams();
  searchParams.set("paginated", "true");
  searchParams.set("page", String(params?.page ?? 1));
  searchParams.set("pageSize", String(params?.pageSize ?? 10));
  if (params?.status && params.status !== "all")
    searchParams.set("status", params.status);
  if (params?.activeOnly) searchParams.set("activeOnly", "true");
  if (params?.search?.trim()) searchParams.set("search", params.search.trim());

  const res = await fetch(`/api/divisions?${searchParams.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch divisions");
  return res.json();
}

async function fetchDivision(id: string): Promise<DivisionDetail> {
  const res = await fetch(`/api/divisions/${id}`);
  if (!res.ok) throw new Error("Failed to fetch division");
  return res.json();
}

async function createDivision(data: DivisionInput): Promise<Division> {
  const res = await fetch("/api/divisions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to create division");
  }
  return res.json();
}

async function updateDivision({
  id,
  ...data
}: DivisionInput & { id: string }): Promise<Division> {
  const res = await fetch(`/api/divisions/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to update division");
  }
  return res.json();
}

async function deleteDivision(id: string): Promise<void> {
  const res = await fetch(`/api/divisions/${id}`, { method: "DELETE" });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to delete division");
  }
}

export function useDivisions(params?: FetchDivisionsParams) {
  return useQuery({
    queryKey: ["divisions", params],
    queryFn: () => fetchDivisions(params),
  });
}

export function usePaginatedDivisions(params?: FetchDivisionsParams) {
  return useQuery({
    queryKey: ["divisions", "paginated", params],
    queryFn: () => fetchPaginatedDivisions(params),
    placeholderData: (prev) => prev,
  });
}

export function useDivision(id: string) {
  return useQuery({
    queryKey: ["divisions", id],
    queryFn: () => fetchDivision(id),
    enabled: !!id,
  });
}

export function useCreateDivision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createDivision,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["divisions"] });
    },
  });
}

export function useUpdateDivision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateDivision,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["divisions"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useDeleteDivision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteDivision,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["divisions"] });
    },
  });
}
