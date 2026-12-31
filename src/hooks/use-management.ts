"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  BulkApproveCabinetInput,
  ConsolidationDecisionInput,
  CreatePeriodCabinetInput,
  CreatePeriodInput,
  MidtermExitInput,
  MidtermJoinInput,
  RatifyPeriodInput,
  SubmitCandidateInput,
  TransferMemberInput,
  UpdatePeriodCabinetInput,
  UpdatePeriodInput,
} from "@/lib/validations/management";

export type CandidateStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ManagementPeriodStatus =
  | "CONSOLIDATION"
  | "PLANNING"
  | "OPERATIONAL"
  | "ARCHIVED";

export interface StudentSnapshot {
  idSantri: string;
  nis: string | null;
  nama: string | null;
  alamat: string | null;
  sidafaStatus?: string | null;
  boyong?: boolean | null;
}

export interface ManagementPeriodSummary {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  status: ManagementPeriodStatus;
  operationalStartedAt: string | null;
  isSubmissionLocked: boolean;
  isRatified: boolean;
  ratifiedAt: string | null;
  ratificationNote: string | null;
  leader: StudentSnapshot | null;
  cabinetCount: number;
  candidateCount: number;
  programCount?: number;
  approvedMemberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface OtherCabinetProposal {
  candidateId: string;
  cabinetId: string;
  cabinetName: string;
  status: CandidateStatus;
  proposalNote: string | null;
  decisionReason: string | null;
}

export interface CandidateWithConflict {
  id: string;
  periodId: string;
  cabinetId: string;
  idSantri: string;
  nis: string;
  nama: string;
  alamat: string;
  sidafaStatus: string;
  boyong: boolean;
  proposalNote: string | null;
  status: CandidateStatus;
  decisionReason: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  cabinet: {
    id: string;
    name: string;
    divisionId: string;
  };
  submittedBy: {
    id: string;
    name: string;
    username: string;
    role: string;
  } | null;
  decidedBy: {
    id: string;
    name: string;
    username: string;
  } | null;
  conflictInfo: {
    isMultipleProposal: boolean;
    proposalCount: number;
    hasActiveConflict: boolean;
    approvedElsewhere: OtherCabinetProposal | null;
    otherProposals: OtherCabinetProposal[];
  };
}

export interface PeriodCabinetDetail {
  id: string;
  periodId: string;
  divisionId: string;
  name: string;
  hasMembers: boolean;
  memberQuota: number | null;
  order: number;
  headIdSantri: string | null;
  headNis: string | null;
  headName: string | null;
  headAddress: string | null;
  headSidafaStatus: string | null;
  headBoyong: boolean | null;
  division: {
    id: string;
    name: string;
    isActive: boolean;
  };
  stats: {
    approvedCount: number;
    pendingCount: number;
    rejectedCount: number;
    multipleProposalCount: number;
    activeConflictCount: number;
  };
  members: CandidateWithConflict[];
}

export type OfficerPositionType = "KETUA_PONDOK" | "KETUA_KABINET" | "ANGGOTA";

export type OfficerEntrySource =
  | "PENETAPAN_AWAL"
  | "KONSOLIDASI"
  | "PENETAPAN_LANGSUNG"
  | "MASUK_TENGAH_PERIODE";

export interface PeriodOfficerHistoryItem {
  id: string;
  periodId: string;
  cabinetId: string | null;
  cabinetName: string | null;
  positionType: OfficerPositionType;
  idSantri: string;
  nis: string;
  nama: string;
  alamat: string;
  isActive: boolean;
  entrySource: OfficerEntrySource;
  entryNote: string | null;
  exitReason: string | null;
  startedAt: string;
  endedAt: string | null;
  createdBy: { id: string; name: string } | null;
  endedBy: { id: string; name: string } | null;
}

export interface RatificationCheck {
  canRatify: boolean;
  blockers: string[];
  warnings: string[];
  cabinetsWithPending: {
    cabinetId: string;
    cabinetName: string;
    pendingCount: number;
  }[];
  cabinetsWithoutHead: {
    cabinetId: string;
    cabinetName: string;
  }[];
  emptyMemberCabinets: {
    cabinetId: string;
    cabinetName: string;
  }[];
}

export interface ManagementPeriodDetail {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  status: ManagementPeriodStatus;
  operationalStartedAt: string | null;
  isSubmissionLocked: boolean;
  isRatified: boolean;
  ratifiedAt: string | null;
  ratifiedBy: {
    id: string;
    name: string;
    username: string;
  } | null;
  ratificationNote: string | null;
  programCount?: number;
  leader: StudentSnapshot | null;
  createdAt: string;
  updatedAt: string;
  cabinets: PeriodCabinetDetail[];
  candidates: CandidateWithConflict[];
  officerHistory: PeriodOfficerHistoryItem[];
  summary: {
    totalCabinets: number;
    cabinetsWithMembers: number;
    totalUniqueCandidates: number;
    totalMultipleProposalStudents: number;
    totalApprovedMembers: number;
    totalPendingProposals: number;
  };
  ratificationCheck: RatificationCheck;
}

async function parseError(res: Response, fallback: string): Promise<never> {
  const err = await res.json().catch(() => null);
  throw new Error(err?.error || fallback);
}

export function useManagementPeriods() {
  return useQuery<ManagementPeriodSummary[]>({
    queryKey: ["management-periods"],
    queryFn: async () => {
      const res = await fetch("/api/management/periods");
      if (!res.ok) return parseError(res, "Gagal memuat periode kepengurusan");
      return res.json();
    },
  });
}

export function useManagementPeriodDetail(periodId?: string | null) {
  return useQuery<ManagementPeriodDetail>({
    queryKey: ["management-period", periodId],
    queryFn: async () => {
      const res = await fetch(`/api/management/periods/${periodId}`);
      if (!res.ok) return parseError(res, "Gagal memuat detail periode");
      return res.json();
    },
    enabled: Boolean(periodId),
  });
}

export function useActiveCandidates(params?: {
  periodId?: string | null;
  cabinetId?: string | null;
  view?: "consolidation";
  enabled?: boolean;
}) {
  return useQuery<ManagementPeriodDetail>({
    queryKey: [
      "management-candidates",
      {
        periodId: params?.periodId,
        cabinetId: params?.cabinetId,
        view: params?.view,
      },
    ],
    queryFn: async () => {
      const searchParams = new URLSearchParams();
      if (params?.periodId) searchParams.set("periodId", params.periodId);
      if (params?.cabinetId) searchParams.set("cabinetId", params.cabinetId);
      if (params?.view) searchParams.set("view", params.view);
      const q = searchParams.toString();
      const res = await fetch(`/api/management/candidates${q ? `?${q}` : ""}`);
      if (!res.ok) return parseError(res, "Gagal memuat daftar kandidat");
      return res.json();
    },
    enabled: params?.enabled ?? true,
  });
}

export function useCreateManagementPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreatePeriodInput) => {
      const res = await fetch("/api/management/periods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) return parseError(res, "Gagal membuat periode baru");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
    },
  });
}

export function useUpdateManagementPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...data
    }: UpdatePeriodInput & { id: string }) => {
      const res = await fetch(`/api/management/periods/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) return parseError(res, "Gagal memperbarui periode");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
    },
  });
}

export function useActivateManagementPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/management/periods/${id}/activate`, {
        method: "POST",
      });
      if (!res.ok) return parseError(res, "Gagal mengaktifkan periode");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
    },
  });
}

export function useSetPeriodLeader() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      idSantri,
    }: {
      periodId: string;
      idSantri: string | null;
    }) => {
      const res = await fetch(`/api/management/periods/${periodId}/leader`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idSantri }),
      });
      if (!res.ok) return parseError(res, "Gagal menetapkan Ketua Pondok");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useRatifyPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      ratificationNote,
    }: RatifyPeriodInput & { periodId: string }) => {
      const res = await fetch(`/api/management/periods/${periodId}/ratify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ratificationNote }),
      });
      if (!res.ok) {
        return parseError(res, "Gagal mengesahkan hasil rapat konsolidasi");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
    },
  });
}

export function useUnratifyPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (periodId: string) => {
      const res = await fetch(`/api/management/periods/${periodId}/unratify`, {
        method: "POST",
      });
      if (!res.ok) {
        return parseError(res, "Gagal membuka revisi pengesahan");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
    },
  });
}

export function useMidtermJoin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      ...data
    }: MidtermJoinInput & { periodId: string }) => {
      const res = await fetch(
        `/api/management/periods/${periodId}/midterm-join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      );
      if (!res.ok) {
        return parseError(res, "Gagal mencatat pengurus masuk");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useMidtermExit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      ...data
    }: MidtermExitInput & { periodId: string }) => {
      const res = await fetch(
        `/api/management/periods/${periodId}/midterm-exit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      );
      if (!res.ok) {
        return parseError(res, "Gagal mencatat pengurus keluar");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useTransferMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      ...data
    }: TransferMemberInput & { periodId: string }) => {
      const res = await fetch(
        `/api/management/periods/${periodId}/transfer-member`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      );
      if (!res.ok) {
        return parseError(res, "Gagal memindahkan anggota ke kabinet tujuan");
      }
      return res.json() as Promise<{
        ok: boolean;
        mode:
          | "APPROVED_TRANSFER"
          | "PENDING_TRANSFER_AND_APPROVE"
          | "PENDING_MOVE";
        studentName: string;
        fromCabinetName: string;
        toCabinetName: string;
        targetCabinetId: string;
      }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useAddPeriodCabinet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      periodId,
      ...data
    }: CreatePeriodCabinetInput & { periodId: string }) => {
      const res = await fetch(`/api/management/periods/${periodId}/cabinets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) return parseError(res, "Gagal menambahkan kabinet");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["divisions"] });
    },
  });
}

export function useUpdatePeriodCabinet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      cabinetId,
      ...data
    }: UpdatePeriodCabinetInput & { cabinetId: string }) => {
      const res = await fetch(`/api/management/cabinets/${cabinetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) return parseError(res, "Gagal memperbarui kabinet");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
      queryClient.invalidateQueries({ queryKey: ["divisions"] });
    },
  });
}

export function useDeletePeriodCabinet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (cabinetId: string) => {
      const res = await fetch(`/api/management/cabinets/${cabinetId}`, {
        method: "DELETE",
      });
      if (!res.ok) return parseError(res, "Gagal menghapus kabinet");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-period-state"] });
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
    },
  });
}

export function useSubmitCandidate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: SubmitCandidateInput) => {
      const res = await fetch("/api/management/candidates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) return parseError(res, "Gagal menyetor kandidat");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useDeleteCandidate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (candidateId: string) => {
      const res = await fetch(`/api/management/candidates/${candidateId}`, {
        method: "DELETE",
      });
      if (!res.ok) return parseError(res, "Gagal menghapus kandidat");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useConsolidationDecision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      candidateId,
      ...data
    }: ConsolidationDecisionInput & { candidateId: string }) => {
      const res = await fetch(
        `/api/management/candidates/${candidateId}/decision`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      );
      if (!res.ok) return parseError(res, "Gagal menyimpan keputusan rapat");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}

export function useBulkApproveCabinet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ cabinetId, decisionReason }: BulkApproveCabinetInput) => {
      const res = await fetch(
        `/api/management/cabinets/${cabinetId}/bulk-approve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decisionReason }),
        }
      );
      if (!res.ok) {
        return parseError(res, "Gagal menyetujui kandidat tunggal");
      }
      return res.json() as Promise<{
        approvedCount: number;
        skippedConflictCount: number;
        skippedInvalidCount?: number;
        approvedIds: string[];
      }>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["management-periods"] });
      queryClient.invalidateQueries({ queryKey: ["management-period"] });
      queryClient.invalidateQueries({ queryKey: ["management-candidates"] });
      queryClient.invalidateQueries({ queryKey: ["sidafa-students"] });
      queryClient.invalidateQueries({ queryKey: ["legacy-officers"] });
    },
  });
}
