"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Scale,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  ArrowRightLeft,
  RotateCcw,
  CheckCheck,
  Building2,
  Loader2,
  Info,
  ShieldCheck,
} from "lucide-react";

import {
  useActiveCandidates,
  useBulkApproveCabinet,
  useConsolidationDecision,
  useUnratifyPeriod,
  useUpdateManagementPeriod,
  type CandidateWithConflict,
} from "@/hooks/use-management";
import { useLegacyOfficers } from "@/hooks/use-legacy-officers";
import { useConfirmation } from "@/contexts/confirmation-context";
import { formatInJakarta } from "@/lib/timezone";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";
import { buildPaginatedResponse } from "@/lib/pagination";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { RatifyPeriodDialog } from "@/components/kepengurusan/ratify-period-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type FilterTab = "all" | "pending" | "double" | "approved" | "rejected";

function statusLabel(status: CandidateWithConflict["status"]) {
  switch (status) {
    case "APPROVED":
      return "Disetujui";
    case "REJECTED":
      return "Ditolak";
    case "PENDING":
    default:
      return "Menunggu";
  }
}

export default function RapatKonsolidasiPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const { confirm } = useConfirmation();

  const { data, isLoading, isError, error, refetch } = useActiveCandidates({
    enabled: isAdmin,
  });
  const { data: legacyData } = useLegacyOfficers({
    enabled: isAdmin,
  });
  const decisionMutation = useConsolidationDecision();
  const bulkApproveMutation = useBulkApproveCabinet();
  const updatePeriodMutation = useUpdateManagementPeriod();
  const unratifyMutation = useUnratifyPeriod();

  const [activeCabinetId, setActiveCabinetId] = useState<string>("");
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [ratifyDialogOpen, setRatifyDialogOpen] = useState(false);

  // Reject reason dialog state
  const [rejectTarget, setRejectTarget] =
    useState<CandidateWithConflict | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const memberCabinets = useMemo(
    () => (data?.cabinets ?? []).filter((c) => c.hasMembers),
    [data]
  );

  const effectiveCabinetId = useMemo(() => {
    if (
      activeCabinetId &&
      memberCabinets.some((c) => c.id === activeCabinetId)
    ) {
      return activeCabinetId;
    }
    return memberCabinets[0]?.id ?? "";
  }, [memberCabinets, activeCabinetId]);

  const selectedCabinet = useMemo(
    () => memberCabinets.find((c) => c.id === effectiveCabinetId) ?? null,
    [memberCabinets, effectiveCabinetId]
  );

  const singlePendingCount = useMemo(() => {
    if (!data || !selectedCabinet) return 0;
    return data.candidates.filter(
      (c) =>
        c.cabinetId === selectedCabinet.id &&
        c.status === "PENDING" &&
        !c.conflictInfo.hasActiveConflict &&
        !c.conflictInfo.approvedElsewhere
    ).length;
  }, [data, selectedCabinet]);

  const cabinetCandidates = useMemo(() => {
    if (!data || !selectedCabinet) return [];
    const list = data.candidates.filter(
      (c) => c.cabinetId === selectedCabinet.id
    );

    const byFilter = list.filter((c) => {
      if (filterTab === "pending") return c.status === "PENDING";
      if (filterTab === "approved") return c.status === "APPROVED";
      if (filterTab === "rejected") return c.status === "REJECTED";
      if (filterTab === "double") return c.conflictInfo.isMultipleProposal;
      return true;
    });

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byFilter;
    return byFilter.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        c.nis.toLowerCase().includes(q) ||
        c.idSantri.toLowerCase().includes(q)
    );
  }, [data, selectedCabinet, filterTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(cabinetCandidates.length / pageSize));
  const effectivePage = Math.min(page, totalPages);
  const paginatedCandidates = useMemo(
    () =>
      buildPaginatedResponse(
        cabinetCandidates.slice(
          (effectivePage - 1) * pageSize,
          effectivePage * pageSize
        ),
        cabinetCandidates.length,
        effectivePage,
        pageSize
      ),
    [cabinetCandidates, effectivePage, pageSize]
  );

  if (session && !isAdmin) {
    return (
      <PageContent title="Rapat Konsolidasi">
        <ErrorState
          title="Akses Dibatasi"
          description="Halaman Rapat Konsolidasi hanya dapat diakses oleh Admin."
        />
      </PageContent>
    );
  }

  async function handleToggleLock() {
    if (!data) return;
    const nextLocked = !data.isSubmissionLocked;
    try {
      await updatePeriodMutation.mutateAsync({
        id: data.id,
        isSubmissionLocked: nextLocked,
      });
      toast.success(
        nextLocked
          ? "Setoran kandidat dikunci untuk rapat konsolidasi"
          : "Kunci setoran kandidat dibuka"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengubah status kunci"
      );
    }
  }

  async function handleApprove(candidate: CandidateWithConflict) {
    if (!selectedCabinet) return;
    const { approvedElsewhere, otherProposals } = candidate.conflictInfo;

    if (approvedElsewhere) {
      const confirmed = await confirm({
        title: `Pindahkan "${candidate.nama}" ke ${selectedCabinet.name}?`,
        description: `Santri ini sudah ditetapkan di ${approvedElsewhere.cabinetName}. Memindahkannya akan mencabut penetapan di ${approvedElsewhere.cabinetName} dan menetapkannya di ${selectedCabinet.name}.`,
        confirmLabel: "Ya, Pindahkan Penetapan",
        variant: "warning",
      });
      if (!confirmed) return;

      try {
        await decisionMutation.mutateAsync({
          candidateId: candidate.id,
          status: "APPROVED",
          reassignFromExisting: true,
          decisionReason: `Dipindahkan dari ${approvedElsewhere.cabinetName} dalam rapat konsolidasi`,
        });
        toast.success(
          `${candidate.nama} dipindahkan dan ditetapkan ke ${selectedCabinet.name}`
        );
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Gagal memindahkan penetapan"
        );
      }
      return;
    }

    const pendingOthers = otherProposals.filter((p) => p.status === "PENDING");
    if (pendingOthers.length > 0) {
      const confirmed = await confirm({
        title: `Tetapkan "${candidate.nama}" ke ${selectedCabinet.name}?`,
        description: `Santri ini juga diusulkan oleh ${pendingOthers
          .map((p) => p.cabinetName)
          .join(", ")}. Jika disetujui di sini, usulan di kabinet lain tersebut akan otomatis ditandai sudah ditetapkan di ${selectedCabinet.name}.`,
        confirmLabel: "Ya, Tetapkan di Kabinet Ini",
        variant: "success",
      });
      if (!confirmed) return;
    }

    try {
      await decisionMutation.mutateAsync({
        candidateId: candidate.id,
        status: "APPROVED",
        reassignFromExisting: false,
      });
      toast.success(
        `${candidate.nama} disetujui untuk ${selectedCabinet.name}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyetujui kandidat"
      );
    }
  }

  async function handleConfirmReject(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;

    try {
      await decisionMutation.mutateAsync({
        candidateId: rejectTarget.id,
        status: "REJECTED",
        decisionReason: rejectReason.trim() || null,
      });
      toast.success(`${rejectTarget.nama} ditolak untuk kabinet ini`);
      setRejectTarget(null);
      setRejectReason("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menolak kandidat"
      );
    }
  }

  async function handleResetPending(candidate: CandidateWithConflict) {
    const confirmed = await confirm({
      title: `Kembalikan "${candidate.nama}" ke status Menunggu?`,
      description:
        candidate.status === "APPROVED"
          ? "Penetapan anggota akan dibatalkan, dan usulan kabinet lain yang sebelumnya ditutup karena penetapan ini akan kembali berstatus Menunggu."
          : "Status penolakan akan dibatalkan agar dapat dibahas kembali.",
      confirmLabel: "Ya, Kembalikan",
      variant: "info",
    });
    if (!confirmed) return;

    try {
      await decisionMutation.mutateAsync({
        candidateId: candidate.id,
        status: "PENDING",
      });
      toast.success(`${candidate.nama} dikembalikan ke status Menunggu`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mereset keputusan"
      );
    }
  }

  async function handleBulkApproveSingle() {
    if (!selectedCabinet) return;
    const confirmed = await confirm({
      title: `Setujui semua kandidat tunggal di ${selectedCabinet.name}?`,
      description:
        "Hanya kandidat yang TIDAK memiliki pengajuan ganda di kabinet lain yang akan disetujui otomatis. Kandidat dengan pengajuan ganda akan tetap dilewati untuk dibahas satu per satu.",
      confirmLabel: "Ya, Setujui Kandidat Tunggal",
      variant: "success",
    });
    if (!confirmed) return;

    try {
      const result = await bulkApproveMutation.mutateAsync({
        cabinetId: selectedCabinet.id,
      });
      const invalidInfo =
        result.skippedInvalidCount && result.skippedInvalidCount > 0
          ? `, ${result.skippedInvalidCount} santri boyong/nonaktif dilewati`
          : "";
      toast.success(
        `${result.approvedCount} kandidat disetujui, ${result.skippedConflictCount} kandidat pengajuan ganda dilewati${invalidInfo}.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyetujui secara kolektif"
      );
    }
  }

  async function handleUnratify() {
    if (!data) return;
    const confirmed = await confirm({
      title: `Buka revisi pengesahan "${data.name}"?`,
      description:
        "Status pengesahan akan dibuka kembali agar Admin dapat mengubah keputusan rapat atau struktur pengurus. Setelah selesai, silakan sahkan kembali.",
      confirmLabel: "Ya, Buka Revisi",
      variant: "warning",
    });
    if (!confirmed) return;

    try {
      await unratifyMutation.mutateAsync(data.id);
      toast.success("Revisi pengesahan dibuka kembali");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal membuka revisi pengesahan"
      );
    }
  }

  if (isLoading) {
    return <LoadingState label="Memuat ruang Rapat Konsolidasi..." />;
  }

  if (isError) {
    return (
      <PageContent title="Rapat Konsolidasi">
        <ErrorState
          title="Gagal memuat data rapat konsolidasi"
          description={
            error instanceof Error
              ? error.message
              : "Pastikan sudah ada periode kepengurusan aktif."
          }
          onRetry={() => refetch()}
        />
      </PageContent>
    );
  }

  if (!data) {
    return (
      <PageContent title="Rapat Konsolidasi">
        <EmptyState
          title="Belum ada periode aktif"
          description="Buat periode kepengurusan terlebih dahulu di halaman Struktur & Periode."
        />
      </PageContent>
    );
  }

  return (
    <PageContent
      title="Rapat Konsolidasi"
      description={`Periode Aktif: ${data.name} — Pembahasan kandidat anggota dilakukan per kabinet dengan indikator pengajuan ganda.`}
      actions={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {!data.isRatified ? (
            <>
              <Button
                variant={data.isSubmissionLocked ? "outline" : "secondary"}
                onClick={handleToggleLock}
                disabled={updatePeriodMutation.isPending}
                className="w-full whitespace-nowrap sm:w-auto"
              >
                {data.isSubmissionLocked ? (
                  <>
                    <Unlock className="mr-2 h-4 w-4" />
                    Setoran Dikunci (Klik untuk Buka)
                  </>
                ) : (
                  <>
                    <Lock className="mr-2 h-4 w-4" />
                    Kunci Setoran Selama Rapat
                  </>
                )}
              </Button>
              <Button
                onClick={() => setRatifyDialogOpen(true)}
                className="w-full whitespace-nowrap bg-emerald-600 hover:bg-emerald-700 sm:w-auto"
              >
                <ShieldCheck className="mr-2 h-4 w-4" />
                Sahkan Hasil Konsolidasi
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              onClick={handleUnratify}
              disabled={unratifyMutation.isPending}
              className="w-full whitespace-nowrap sm:w-auto"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Buka Revisi Pengesahan
            </Button>
          )}
        </div>
      }
    >
      {data.isRatified && (
        <Alert className="border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <AlertTitle>Hasil Rapat Konsolidasi Telah Disahkan</AlertTitle>
          <AlertDescription className="text-xs">
            Disahkan oleh{" "}
            <strong>{data.ratifiedBy?.name ?? "Admin"}</strong>
            {data.ratifiedAt
              ? ` pada ${formatInJakarta(data.ratifiedAt, "dd MMM yyyy, HH:mm")} WIB`
              : ""}
            . Seluruh keputusan rapat dikunci agar struktur resmi tetap rapi.
            {data.ratificationNote ? ` Catatan: "${data.ratificationNote}"` : ""}
          </AlertDescription>
        </Alert>
      )}
      {/* Summary Bar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Kabinet Dibahas</CardDescription>
            <CardTitle className="text-2xl">{memberCabinets.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Kandidat Unik</CardDescription>
            <CardTitle className="text-2xl">
              {data.summary.totalUniqueCandidates}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pengajuan Ganda</CardDescription>
            <CardTitle className="text-2xl text-amber-600 dark:text-amber-400">
              {data.summary.totalMultipleProposalStudents}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Sudah Ditetapkan / Menunggu</CardDescription>
            <CardTitle className="text-2xl">
              {data.summary.totalApprovedMembers} /{" "}
              <span className="text-muted-foreground">
                {data.summary.totalPendingProposals}
              </span>
            </CardTitle>
          </CardHeader>
        </Card>
        <Link
          href="/dashboard/kepengurusan/pengurus-lama"
          className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Card
            className={cn(
              "h-full transition-colors hover:bg-muted/30",
              (legacyData?.summary.unassignedCount ?? 0) > 0 &&
                "border-rose-200 dark:border-rose-900/60"
            )}
          >
            <CardHeader className="pb-2">
              <CardDescription>Pengurus Lama Belum Masuk</CardDescription>
              <CardTitle
                className={cn(
                  "text-2xl tabular-nums",
                  (legacyData?.summary.unassignedCount ?? 0) > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                )}
              >
                {legacyData ? legacyData.summary.unassignedCount : "-"}
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                {legacyData
                  ? legacyData.summary.totalTracked > 0
                    ? `dari ${legacyData.summary.totalTracked} dipantau • Lihat daftar →`
                    : "Belum ada data • Import →"
                  : "Memuat..."}
              </p>
            </CardHeader>
          </Card>
        </Link>
      </div>

      {memberCabinets.length === 0 ? (
        <EmptyState
          title="Belum ada kabinet yang memiliki anggota"
          description="Tambahkan kabinet dengan opsi memiliki anggota di menu Struktur & Periode."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          {/* Panel Kiri: Daftar Kabinet (1 per 1) */}
          <Card className="h-fit">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-primary" />
                Daftar Kabinet
              </CardTitle>
              <CardDescription>
                Pilih kabinet untuk dibahas satu per satu
              </CardDescription>
            </CardHeader>
            <CardContent className="max-h-[420px] space-y-2 overflow-y-auto lg:max-h-[calc(100vh-260px)]">
              {memberCabinets.map((cabinet, idx) => {
                const isSelected = cabinet.id === effectiveCabinetId;
                return (
                  <button
                    key={cabinet.id}
                    type="button"
                    onClick={() => {
                      setActiveCabinetId(cabinet.id);
                      setPage(1);
                    }}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-all",
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "hover:bg-muted/50"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm">
                          {idx + 1}. {cabinet.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Ketua: {cabinet.headName || "Belum ditentukan"}
                        </p>
                      </div>
                      <Badge variant="outline" className="text-xs shrink-0">
                        {cabinet.stats.approvedCount}
                        {cabinet.memberQuota ? `/${cabinet.memberQuota}` : ""}
                      </Badge>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {cabinet.stats.pendingCount > 0 ? (
                        <Badge variant="secondary" className="text-[11px]">
                          {cabinet.stats.pendingCount} menunggu
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-emerald-300 text-[11px] text-emerald-700 dark:text-emerald-300"
                        >
                          Selesai dibahas
                        </Badge>
                      )}
                      {cabinet.stats.activeConflictCount > 0 && (
                        <Badge
                          variant="outline"
                          className="border-amber-300 text-[11px] text-amber-700 dark:text-amber-300"
                        >
                          {cabinet.stats.activeConflictCount} ganda
                        </Badge>
                      )}
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Panel Kanan: Pembahasan Kandidat Kabinet Terpilih */}
          {selectedCabinet && (
            <Card>
              <CardHeader className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Scale className="h-5 w-5 text-primary" />
                      Pembahasan — {selectedCabinet.name}
                    </CardTitle>
                    <CardDescription>
                      Ketua Kabinet:{" "}
                      <span className="font-medium text-foreground">
                        {selectedCabinet.headName || "Belum ditetapkan"}
                      </span>{" "}
                      • Anggota disetujui:{" "}
                      <span className="font-medium text-foreground">
                        {selectedCabinet.stats.approvedCount}
                        {selectedCabinet.memberQuota
                          ? ` dari target ${selectedCabinet.memberQuota}`
                          : ""}
                      </span>
                    </CardDescription>
                  </div>

                  {!data.isRatified && singlePendingCount > 0 ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleBulkApproveSingle}
                      disabled={bulkApproveMutation.isPending}
                      className="shrink-0 whitespace-nowrap"
                    >
                      {bulkApproveMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCheck className="mr-2 h-4 w-4" />
                      )}
                      Setujui Kandidat Tunggal ({singlePendingCount})
                    </Button>
                  ) : !data.isRatified &&
                    selectedCabinet.stats.pendingCount > 0 ? (
                    <Badge
                      variant="outline"
                      className="w-fit shrink-0 text-xs text-muted-foreground"
                    >
                      Semua menunggu berstatus pengajuan ganda
                    </Badge>
                  ) : null}
                </div>

                {/* Filters */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { key: "all", label: "Semua" },
                        {
                          key: "pending",
                          label: `Menunggu (${selectedCabinet.stats.pendingCount})`,
                        },
                        {
                          key: "double",
                          label: `Pengajuan Ganda (${selectedCabinet.stats.multipleProposalCount})`,
                        },
                        {
                          key: "approved",
                          label: `Disetujui (${selectedCabinet.stats.approvedCount})`,
                        },
                        {
                          key: "rejected",
                          label: `Ditolak (${selectedCabinet.stats.rejectedCount})`,
                        },
                      ] as const
                    ).map((tab) => (
                      <Button
                        key={tab.key}
                        type="button"
                        size="sm"
                        variant={filterTab === tab.key ? "default" : "outline"}
                        className="h-8 text-xs"
                        onClick={() => {
                          setFilterTab(tab.key);
                          setPage(1);
                        }}
                      >
                        {tab.label}
                      </Button>
                    ))}
                  </div>

                  <Input
                    placeholder="Cari nama/NIS..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    className="h-8 w-full sm:w-52"
                  />
                </div>
              </CardHeader>

              <CardContent>
                {cabinetCandidates.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
                    <p>Tidak ada kandidat pada filter ini.</p>
                    {(filterTab !== "all" || searchQuery.trim() !== "") && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setFilterTab("all");
                          setSearchQuery("");
                          setPage(1);
                        }}
                      >
                        Reset Filter
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      {paginatedCandidates.data.map((candidate) => {
                      const { approvedElsewhere, otherProposals } =
                        candidate.conflictInfo;
                      const hasPendingElsewhere = otherProposals.some(
                        (p) => p.status === "PENDING"
                      );
                      const isMutating =
                        decisionMutation.isPending &&
                        decisionMutation.variables?.candidateId === candidate.id;

                      return (
                        <div
                          key={candidate.id}
                          className={cn(
                            "space-y-3 rounded-lg border p-4 transition-colors",
                            candidate.status === "APPROVED" &&
                              "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20",
                            candidate.status === "PENDING" &&
                              approvedElsewhere &&
                              "border-destructive/40 bg-destructive/5",
                            candidate.status === "PENDING" &&
                              !approvedElsewhere &&
                              hasPendingElsewhere &&
                              "border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20"
                          )}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-base font-semibold">
                                  {candidate.nama}
                                </span>
                                <Badge variant="outline" className="text-xs">
                                  NIS: {candidate.nis}
                                </Badge>
                                <Badge variant="secondary" className="text-xs">
                                  ID: {candidate.idSantri}
                                </Badge>
                                {candidate.boyong && (
                                  <Badge
                                    variant="destructive"
                                    className="text-xs"
                                  >
                                    Boyong
                                  </Badge>
                                )}
                                {candidate.status === "APPROVED" && (
                                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
                                    <CheckCircle2 className="mr-1 h-3 w-3" />
                                    Disetujui
                                  </Badge>
                                )}
                                {candidate.status === "REJECTED" && (
                                  <Badge
                                    variant="destructive"
                                    className="text-xs"
                                  >
                                    <XCircle className="mr-1 h-3 w-3" />
                                    Ditolak
                                  </Badge>
                                )}
                                {candidate.status === "PENDING" && (
                                  <Badge variant="outline" className="text-xs">
                                    <Clock className="mr-1 h-3 w-3" />
                                    Menunggu
                                  </Badge>
                                )}
                                {approvedElsewhere ? (
                                  <Badge
                                    variant="destructive"
                                    className="text-xs"
                                  >
                                    <AlertTriangle className="mr-1 h-3 w-3" />
                                    Ditetapkan di {approvedElsewhere.cabinetName}
                                  </Badge>
                                ) : otherProposals.length > 0 ? (
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "text-xs",
                                      hasPendingElsewhere
                                        ? "border-amber-400 bg-amber-100/70 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                        : "text-muted-foreground"
                                    )}
                                  >
                                    <AlertTriangle className="mr-1 h-3 w-3" />
                                    {hasPendingElsewhere
                                      ? `Ganda dengan: ${otherProposals
                                          .filter((p) => p.status === "PENDING")
                                          .map((p) => p.cabinetName)
                                          .join(", ")}`
                                      : `Pernah diajukan: ${otherProposals
                                          .map((p) => p.cabinetName)
                                          .join(", ")}`}
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Alamat: {candidate.alamat || "-"}
                                {candidate.submittedBy
                                  ? ` • Disetor oleh ${candidate.submittedBy.name}`
                                  : ""}
                              </p>
                              {candidate.proposalNote && (
                                <p className="text-sm text-foreground/90">
                                  Catatan pengajuan:{" "}
                                  <span className="italic">
                                    &ldquo;{candidate.proposalNote}&rdquo;
                                  </span>
                                </p>
                              )}
                              {candidate.decisionReason && (
                                <p className="text-xs text-muted-foreground">
                                  Catatan keputusan: {candidate.decisionReason}
                                </p>
                              )}
                            </div>

                            {/* Action Buttons */}
                            {!data.isRatified && (
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {candidate.status === "PENDING" && (
                                  <>
                                    {approvedElsewhere ? (
                                      <Button
                                        size="sm"
                                        variant="secondary"
                                        disabled={isMutating}
                                        onClick={() => handleApprove(candidate)}
                                      >
                                        <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" />
                                        Pindahkan ke Kabinet Ini
                                      </Button>
                                    ) : (
                                      <Button
                                        size="sm"
                                        disabled={isMutating}
                                        onClick={() => handleApprove(candidate)}
                                      >
                                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                        Setujui
                                      </Button>
                                    )}
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="text-destructive hover:text-destructive"
                                      disabled={isMutating}
                                      onClick={() => {
                                        setRejectTarget(candidate);
                                        setRejectReason("");
                                      }}
                                    >
                                      <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                      Tolak
                                    </Button>
                                  </>
                                )}

                                {candidate.status === "REJECTED" && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant={
                                        approvedElsewhere
                                          ? "secondary"
                                          : "outline"
                                      }
                                      disabled={isMutating}
                                      onClick={() => handleApprove(candidate)}
                                    >
                                      {approvedElsewhere ? (
                                        <>
                                          <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" />
                                          Pindahkan ke Kabinet Ini
                                        </>
                                      ) : (
                                        <>
                                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                          Setujui
                                        </>
                                      )}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={isMutating}
                                      onClick={() =>
                                        handleResetPending(candidate)
                                      }
                                    >
                                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                      Menunggu
                                    </Button>
                                  </>
                                )}

                                {candidate.status === "APPROVED" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={isMutating}
                                    onClick={() => handleResetPending(candidate)}
                                  >
                                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                    Batalkan Penetapan
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Indikator Pengajuan Ganda / Konflik Penempatan */}
                          {approvedElsewhere ? (
                            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs">
                              <p className="flex items-center gap-1.5 font-semibold text-destructive">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                Sudah Ditetapkan di{" "}
                                {approvedElsewhere.cabinetName}
                              </p>
                              <p className="mt-0.5 text-muted-foreground">
                                Karena tidak boleh merangkap, santri ini tidak
                                dapat langsung disetujui di sini kecuali
                                penetapannya dipindahkan dari{" "}
                                {approvedElsewhere.cabinetName}.
                              </p>
                            </div>
                          ) : otherProposals.length > 0 ? (
                            <div
                              className={cn(
                                "rounded-md border p-2.5 text-xs",
                                hasPendingElsewhere
                                  ? "border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30"
                                  : "bg-muted/40"
                              )}
                            >
                              <p
                                className={cn(
                                  "flex items-center gap-1.5 font-semibold",
                                  hasPendingElsewhere
                                    ? "text-amber-800 dark:text-amber-300"
                                    : "text-foreground"
                                )}
                              >
                                {hasPendingElsewhere ? (
                                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <Info className="h-3.5 w-3.5 shrink-0" />
                                )}
                                {hasPendingElsewhere
                                  ? `Indikator Pengajuan Ganda (${candidate.conflictInfo.proposalCount} Kabinet)`
                                  : "Riwayat Pengajuan di Kabinet Lain"}
                              </p>
                              <ul className="mt-1 space-y-1 text-muted-foreground">
                                {otherProposals.map((other) => (
                                  <li key={other.candidateId}>
                                    • <strong>{other.cabinetName}</strong> —{" "}
                                    {statusLabel(other.status)}
                                    {other.proposalNote
                                      ? ` (Catatan: "${other.proposalNote}")`
                                      : ""}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                    </div>

                    <DataPagination
                      meta={paginatedCandidates.meta}
                      onPageChange={setPage}
                      onPageSizeChange={(nextSize) => {
                        setPageSize(nextSize);
                        setPage(1);
                      }}
                      itemLabel="kandidat"
                      className="mt-4"
                    />
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tolak Kandidat — {rejectTarget?.nama}</DialogTitle>
            <DialogDescription>
              Kandidat akan ditolak untuk {selectedCabinet?.name}. Jika santri
              juga diusulkan di kabinet lain, usulan di kabinet lain tetap
              menunggu pembahasan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReject} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reject-reason">
                Alasan Penolakan / Catatan Rapat (Opsional)
              </Label>
              <Textarea
                id="reject-reason"
                rows={3}
                placeholder="Contoh: Lebih dibutuhkan di kabinet lain / belum memenuhi syarat..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={decisionMutation.isPending}
              >
                {decisionMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Tolak Kandidat"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <RatifyPeriodDialog
        open={ratifyDialogOpen}
        onOpenChange={setRatifyDialogOpen}
        period={data}
        onSelectCabinet={(cabinetId) => {
          setActiveCabinetId(cabinetId);
          setPage(1);
        }}
      />
    </PageContent>
  );
}
