"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  NominateLegacyOfficerInput,
  UpdateLegacyOfficerInput,
} from "@/lib/validations/management";

export type LegacyMatchStatus =
  | "UNASSIGNED"
  | "CLOSED"
  | "PENDING"
  | "APPROVED"
  | "REJECTED";

export type LegacyOfficerFollowUpStatus =
  | "BELUM_DITENTUKAN"
  | "LANJUT"
  | "BOYONG"
  | "TIDAK_LANJUT";

export interface LegacyOfficerProposalMatch {
  candidateId: string;
  cabinetId: string;
  cabinetName: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  proposalNote: string | null;
  decisionReason: string | null;
}

export type LegacyOfficerSource = "PREVIOUS_PERIOD" | "EXCEL_IMPORT";

export interface LegacyOfficerItem {
  id: string;
  idSantri: string | null;
  nis: string;
  nama: string;
  oldUnit: string | null;
  alamat: string | null;
  batchLabel: string | null;
  followUpStatus: LegacyOfficerFollowUpStatus;
  followUpNote: string | null;
  createdAt: string;
  updatedAt: string;
  matchStatus: LegacyMatchStatus;
  matchedProposals: LegacyOfficerProposalMatch[];
}

export interface LegacyOfficersOverviewResponse {
  source: LegacyOfficerSource;
  previousPeriod: {
    id: string;
    name: string;
  } | null;
  activePeriod: {
    id: string;
    name: string;
    isRatified: boolean;
    isSubmissionLocked: boolean;
    memberCabinets: {
      id: string;
      name: string;
      divisionId: string;
      memberQuota: number | null;
    }[];
  } | null;
  batchLabels: string[];
  units: string[];
  summary: {
    totalTracked: number;
    unassignedCount: number;
    closedCount: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    excludedLeaderCount: number;
  };
  data: LegacyOfficerItem[];
}

async function parseError(res: Response, fallback: string): Promise<never> {
  const err = await res.json().catch(() => null);
  throw new Error(err?.error || fallback);
}

export function useLegacyOfficers(params?: {
  matchStatus?: LegacyMatchStatus | "ALL";
  followUpStatus?: LegacyOfficerFollowUpStatus | "ALL";
  oldUnit?: string;
  search?: string;
  enabled?: boolean;
}) {
  return useQuery<LegacyOfficersOverviewResponse>({
    queryKey: ["legacy-officers", params],
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params?.matchStatus && params.matchStatus !== "ALL") {
        sp.set("matchStatus", params.matchStatus);
      }
      if (params?.followUpStatus && params.followUpStatus !== "ALL") {
        sp.set("followUpStatus", params.followUpStatus);
      }
      if (params?.oldUnit && params.oldUnit !== "ALL") {
        sp.set("oldUnit", params.oldUnit);
      }
      if (params?.search?.trim()) {
        sp.set("search", params.search.trim());
      }
      const q = sp.toString();
      const res = await fetch(
        `/api/management/legacy-officers${q ? `?${q}` : ""}`
      );
      if (!res.ok) {
        return parseError(res, "Gagal memuat pendataan pengurus lama");
      }
      return res.json();
    },
    enabled: params?.enabled ?? true,
    placeholderData: (prev) => prev,
  });
}

export function useImportLegacyOfficers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      file: File;
      mode: "upsert" | "replace";
      batchLabel?: string;
    }) => {
      const formData = new FormData();
      formData.append("file", payload.file);
      formData.append("mode", payload.mode);
      if (payload.batchLabel?.trim()) {
        formData.append("batchLabel", payload.batchLabel.trim());
      }

      const res = await fetch("/api/management/legacy-officers/import", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        return parseError(res, "Gagal mengimpor file Excel pengurus lama");
      }
      return res.json() as Promise<{
        mode: string;
        importedCount: number;
        createdCount: number;
        updatedCount: number;
        skippedRows: number;
      }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useUpdateLegacyOfficer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...data
    }: UpdateLegacyOfficerInput & { id: string }) => {
      const res = await fetch(`/api/management/legacy-officers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        return parseError(res, "Gagal memperbarui keterangan pengurus lama");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useDeleteLegacyOfficer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/management/legacy-officers/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        return parseError(res, "Gagal menghapus data pengurus lama");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useClearLegacyOfficers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/management/legacy-officers", {
        method: "DELETE",
      });
      if (!res.ok) {
        return parseError(res, "Gagal menghapus semua data pengurus lama");
      }
      return res.json() as Promise<{ deletedCount: number; message: string }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useNominateLegacyOfficer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...data
    }: NominateLegacyOfficerInput & { id: string }) => {
      const res = await fetch(
        `/api/management/legacy-officers/${id}/nominate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      );
      if (!res.ok) {
        return parseError(res, "Gagal menyetorkan pengurus lama ke kandidat");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
    },
  });
}
