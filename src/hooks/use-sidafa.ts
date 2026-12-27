"use client";

import { useQuery } from "@tanstack/react-query";
import type { SidafaAutocompleteMeta, SidafaStudent } from "@/server/sidafa";

export interface EnrichedSidafaStudent extends SidafaStudent {
  periodContext: {
    periodId: string;
    periodName: string;
    currentRole: {
      type: "KETUA_PONDOK" | "KETUA_KABINET" | "ANGGOTA";
      label: string;
      cabinetId?: string;
      cabinetName?: string;
    } | null;
    alreadyProposedInSelectedCabinet: boolean;
    selectedCabinetProposalStatus?: "PENDING" | "APPROVED" | "REJECTED" | null;
    proposedInCabinets: {
      cabinetId: string;
      cabinetName: string;
      status: "PENDING" | "APPROVED" | "REJECTED";
    }[];
  } | null;
}

export interface SidafaStudentsQueryResult {
  success: boolean;
  message: string;
  data: EnrichedSidafaStudent[];
  meta: SidafaAutocompleteMeta;
}

export interface UseSidafaStudentsParams {
  search?: string;
  limit?: number;
  periodId?: string;
  cabinetId?: string;
  enabled?: boolean;
}

async function fetchSidafaStudents(
  params: UseSidafaStudentsParams
): Promise<SidafaStudentsQueryResult> {
  const searchParams = new URLSearchParams();
  if (params.search?.trim()) {
    searchParams.set("search", params.search.trim());
  }
  searchParams.set("limit", String(params.limit ?? 20));
  if (params.periodId) {
    searchParams.set("periodId", params.periodId);
  }
  if (params.cabinetId) {
    searchParams.set("cabinetId", params.cabinetId);
  }

  const res = await fetch(`/api/sidafa/students?${searchParams.toString()}`);
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.error || "Gagal mengambil data santri");
  }
  return res.json();
}

export function useSidafaStudents(params: UseSidafaStudentsParams) {
  return useQuery({
    queryKey: ["sidafa-students", params],
    queryFn: () => fetchSidafaStudents(params),
    enabled: params.enabled ?? true,
    placeholderData: (prev) => prev,
  });
}
