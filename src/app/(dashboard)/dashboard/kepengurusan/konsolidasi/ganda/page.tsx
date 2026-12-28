"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ArrowRightLeft,
  RotateCcw,
  Monitor,
  Minimize2,
  Search,
  Building2,
  Users,
  ShieldCheck,
  Loader2,
} from "lucide-react";

import {
  useActiveCandidates,
  useConsolidationDecision,
  type CandidateWithConflict,
  type PeriodCabinetDetail,
} from "@/hooks/use-management";
import { useConfirmation } from "@/contexts/confirmation-context";
import { useManagementRealtime } from "@/hooks/use-management-realtime";
import { useProjectorMode } from "@/hooks/use-projector-mode";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";
import { buildPaginatedResponse } from "@/lib/pagination";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type ConflictFilter = "unresolved" | "all" | "resolved";

interface MultipleProposalGroup {
  idSantri: string;
  nis: string;
  nama: string;
  alamat: string;
  boyong: boolean;
  proposals: CandidateWithConflict[];
  approvedProposal: CandidateWithConflict | null;
  pendingCount: number;
  isUnresolved: boolean;
}

export default function PengajuanGandaPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const isCoordinator = session?.user?.role === "KOORDINATOR";
  const canAccess = isAdmin || isCoordinator;
  const { confirm } = useConfirmation();
  const { projectorMode, toggleProjectorMode } = useProjectorMode();

  const { data, isLoading, isError, error, refetch } = useActiveCandidates({
    view: "consolidation",
    enabled: canAccess,
  });
  const { status: realtimeStatus } = useManagementRealtime({
    enabled: canAccess,
  });
  const decisionMutation = useConsolidationDecision();

  const [filter, setFilter] = useState<ConflictFilter>("unresolved");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(8);

  const cabinetMap = useMemo(() => {
    const map = new Map<string, PeriodCabinetDetail>();
    for (const cab of data?.cabinets ?? []) {
      map.set(cab.id, cab);
    }
    return map;
  }, [data]);

  // Group candidates by idSantri where proposal count >= 2
  const allGroups = useMemo<MultipleProposalGroup[]>(() => {
    if (!data) return [];
    const byStudent = new Map<string, CandidateWithConflict[]>();
    for (const candidate of data.candidates) {
      const list = byStudent.get(candidate.idSantri) ?? [];
      list.push(candidate);
      byStudent.set(candidate.idSantri, list);
    }

    const groups: MultipleProposalGroup[] = [];
    for (const [idSantri, proposals] of byStudent.entries()) {
      if (proposals.length < 2) continue;

      const sortedProposals = [...proposals].sort((a, b) => {
        if (a.status === "APPROVED" && b.status !== "APPROVED") return -1;
        if (b.status === "APPROVED" && a.status !== "APPROVED") return 1;
        if (a.status === "PENDING" && b.status !== "PENDING") return -1;
        if (b.status === "PENDING" && a.status !== "PENDING") return 1;
        return a.cabinet.name.localeCompare(b.cabinet.name, "id");
      });

      const approvedProposal =
        sortedProposals.find((p) => p.status === "APPROVED") ?? null;
      const pendingCount = sortedProposals.filter(
        (p) => p.status === "PENDING"
      ).length;
      const isUnresolved = !approvedProposal && pendingCount > 0;
      const first = sortedProposals[0];

      groups.push({
        idSantri,
        nis: first.nis,
        nama: first.nama,
        alamat: first.alamat,
        boyong: first.boyong,
        proposals: sortedProposals,
        approvedProposal,
        pendingCount,
        isUnresolved,
      });
    }

    // Unresolved first, then alphabetical by student name
    return groups.sort((a, b) => {
      if (a.isUnresolved !== b.isUnresolved) return a.isUnresolved ? -1 : 1;
      return a.nama.localeCompare(b.nama, "id");
    });
  }, [data]);

  const unresolvedCount = useMemo(
    () => allGroups.filter((g) => g.isUnresolved).length,
    [allGroups]
  );
  const resolvedCount = allGroups.length - unresolvedCount;
  const resolvedPercent =
    allGroups.length > 0
      ? Math.round((resolvedCount / allGroups.length) * 100)
      : 100;

  const filteredGroups = useMemo(() => {
    const byFilter = allGroups.filter((g) => {
      if (filter === "unresolved") return g.isUnresolved;
      if (filter === "resolved") return !g.isUnresolved;
      return true;
    });

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byFilter;
    return byFilter.filter(
      (g) =>
        g.nama.toLowerCase().includes(q) ||
        g.nis.toLowerCase().includes(q) ||
        g.idSantri.toLowerCase().includes(q) ||
        g.proposals.some((p) => p.cabinet.name.toLowerCase().includes(q))
    );
  }, [allGroups, filter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredGroups.length / pageSize));
  const effectivePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () =>
      buildPaginatedResponse(
        filteredGroups.slice(
          (effectivePage - 1) * pageSize,
          effectivePage * pageSize
        ),
        filteredGroups.length,
        effectivePage,
        pageSize
      ),
    [filteredGroups, effectivePage, pageSize]
  );

  async function handleAssignToCabinet(
    group: MultipleProposalGroup,
    targetProposal: CandidateWithConflict
  ) {
    const isReassign =
      Boolean(group.approvedProposal) &&
      group.approvedProposal?.id !== targetProposal.id;

    const confirmed = await confirm({
      title: isReassign
        ? `Pindahkan "${group.nama}" ke ${targetProposal.cabinet.name}?`
        : `Tetapkan "${group.nama}" ke ${targetProposal.cabinet.name}?`,
      description: isReassign
        ? `Penetapan sebelumnya di ${group.approvedProposal?.cabinet.name} akan dicabut dan dipindahkan ke ${targetProposal.cabinet.name}.`
        : `Usulan ${group.nama} di ${group.proposals.length - 1} kabinet lainnya akan otomatis ditutup karena sudah ditetapkan di ${targetProposal.cabinet.name}.`,
      confirmLabel: isReassign
        ? `Ya, Pindahkan ke ${targetProposal.cabinet.name}`
        : `Ya, Tetapkan ke ${targetProposal.cabinet.name}`,
      variant: isReassign ? "warning" : "success",
    });
    if (!confirmed) return;

    try {
      await decisionMutation.mutateAsync({
        candidateId: targetProposal.id,
        status: "APPROVED",
        reassignFromExisting: isReassign,
        decisionReason: isReassign
          ? `Dipindahkan dari ${group.approvedProposal?.cabinet.name} pada sesi pengajuan ganda`
          : "Diputuskan pada sesi penyelesaian pengajuan ganda",
      });
      toast.success(
        `${group.nama} resmi ditetapkan ke ${targetProposal.cabinet.name}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menetapkan santri"
      );
    }
  }

  async function handleCancelApproval(
    group: MultipleProposalGroup,
    approvedProposal: CandidateWithConflict
  ) {
    const confirmed = await confirm({
      title: `Batalkan penetapan "${group.nama}" di ${approvedProposal.cabinet.name}?`,
      description:
        "Usulan di kabinet ini dan kabinet lain yang sebelumnya ditutup otomatis akan kembali ke status Menunggu untuk dibahas ulang.",
      confirmLabel: "Ya, Batalkan",
      variant: "info",
    });
    if (!confirmed) return;

    try {
      await decisionMutation.mutateAsync({
        candidateId: approvedProposal.id,
        status: "PENDING",
      });
      toast.success(`${group.nama} dikembalikan ke status Menunggu`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal membatalkan penetapan"
      );
    }
  }

  async function handleRejectProposal(
    group: MultipleProposalGroup,
    proposal: CandidateWithConflict
  ) {
    try {
      await decisionMutation.mutateAsync({
        candidateId: proposal.id,
        status: "REJECTED",
        decisionReason: "Ditolak pada sesi pembahasan pengajuan ganda",
      });
      toast.success(
        `Usulan ${group.nama} untuk ${proposal.cabinet.name} ditolak`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menolak usulan"
      );
    }
  }

  if (session && !canAccess) {
    return (
      <ErrorState
        title="Akses Dibatasi"
        description="Halaman Pengajuan Ganda hanya dapat diakses oleh Admin dan Koordinator."
      />
    );
  }

  if (isLoading) {
    return <LoadingState label="Memuat daftar pengajuan ganda..." />;
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Gagal memuat data pengajuan ganda"
        description={
          error instanceof Error
            ? error.message
            : "Pastikan sudah ada periode kepengurusan aktif."
        }
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        projectorMode
          ? "lg:h-[calc(100dvh-2rem)] lg:overflow-hidden"
          : "lg:h-[calc(100dvh-6.5rem)] lg:overflow-hidden"
      )}
    >
      {/* Compact Projector-Friendly Header Bar */}
      <div className="flex shrink-0 flex-col gap-3 rounded-xl border bg-card p-3.5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="-ml-2 h-8 px-2">
              <Link href="/dashboard/kepengurusan/konsolidasi">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Kembali ke Rapat
              </Link>
            </Button>
            <Badge
              variant="outline"
              className="border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
            >
              <AlertTriangle className="mr-1 h-3.5 w-3.5" />
              Sesi Pengajuan Ganda
            </Badge>
            <Badge variant="secondary">{data.name}</Badge>
            {!isAdmin && (
              <Badge variant="outline" className="text-xs">
                Mode Lihat (Read-Only)
              </Badge>
            )}
            <Badge
              variant="outline"
              className={cn(
                "gap-1.5 text-xs",
                realtimeStatus === "live"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300"
              )}
              title="Pembaruan otomatis secara real-time (SSE)"
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  realtimeStatus === "live"
                    ? "animate-pulse bg-emerald-500"
                    : "bg-amber-500"
                )}
              />
              {realtimeStatus === "live"
                ? "Live"
                : realtimeStatus === "reconnecting"
                  ? "Menyambung..."
                  : "Menghubungkan..."}
            </Badge>
          </div>
          <h1
            className={cn(
              "font-bold tracking-tight",
              projectorMode ? "text-2xl lg:text-3xl" : "text-xl lg:text-2xl"
            )}
          >
            Penyelesaian Santri Pengajuan Ganda
          </h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Bandingkan kabinet yang mengusulkan santri yang sama berdampingan,
            lalu tentukan langsung masuk ke kabinet mana dalam 1 klik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={projectorMode ? "default" : "outline"}
            onClick={toggleProjectorMode}
          >
            {projectorMode ? (
              <>
                <Minimize2 className="mr-2 h-4 w-4" />
                Keluar Mode Proyektor
              </>
            ) : (
              <>
                <Monitor className="mr-2 h-4 w-4" />
                Mode Proyektor
              </>
            )}
          </Button>
        </div>
      </div>

      {data.isRatified && (
        <Alert className="shrink-0 border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <AlertTitle>Hasil Rapat Sudah Disahkan</AlertTitle>
          <AlertDescription className="text-xs">
            Keputusan pengajuan ganda dikunci karena periode ini telah disahkan.
          </AlertDescription>
        </Alert>
      )}

      {/* Progress & Filter Strip */}
      <div className="flex shrink-0 flex-col gap-3 rounded-xl border bg-card p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                key: "unresolved",
                label: `Perlu Diputuskan (${unresolvedCount})`,
              },
              {
                key: "all",
                label: `Semua Ganda (${allGroups.length})`,
              },
              {
                key: "resolved",
                label: `Sudah Selesai (${resolvedCount})`,
              },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.key}
              type="button"
              size="sm"
              variant={filter === tab.key ? "default" : "outline"}
              className="h-9 text-xs sm:text-sm"
              onClick={() => {
                setFilter(tab.key);
                setPage(1);
              }}
            >
              {tab.label}
            </Button>
          ))}

          <div className="hidden items-center gap-2 border-l pl-3 text-xs text-muted-foreground sm:flex">
            <span>Progres:</span>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${resolvedPercent}%` }}
              />
            </div>
            <span className="font-semibold text-foreground tabular-nums">
              {resolvedCount}/{allGroups.length} ({resolvedPercent}%)
            </span>
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari nama santri, NIS, atau kabinet..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            className="h-9 pl-8"
          />
        </div>
      </div>

      {/* Groups List */}
      {allGroups.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Tidak ada pengajuan ganda"
          description="Semua kandidat pada periode ini hanya diusulkan oleh satu kabinet saja."
        />
      ) : filteredGroups.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-600" />
            <div className="space-y-1">
              <p className="text-base font-semibold">
                {filter === "unresolved"
                  ? "Semua santri pengajuan ganda sudah diputuskan!"
                  : "Tidak ada data yang cocok dengan pencarian."}
              </p>
              <p className="text-sm text-muted-foreground">
                {filter === "unresolved"
                  ? "Anda bisa kembali ke halaman Rapat Konsolidasi untuk menyelesaikan pembahasan kabinet atau mengesahkan hasil."
                  : "Coba ubah filter atau kata kunci pencarian."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {filter !== "all" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFilter("all");
                    setSearchQuery("");
                    setPage(1);
                  }}
                >
                  Lihat Semua Pengajuan Ganda
                </Button>
              )}
              <Button asChild size="sm">
                <Link href="/dashboard/kepengurusan/konsolidasi">
                  Kembali ke Rapat Konsolidasi
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {paginated.data.map((group, idx) => {
              const rowNumber =
                (paginated.meta.page - 1) * paginated.meta.pageSize + idx + 1;
              const isAnyMutating =
                decisionMutation.isPending &&
                group.proposals.some(
                  (p) => p.id === decisionMutation.variables?.candidateId
                );

              return (
                <Card
                  key={group.idSantri}
                  className={cn(
                    "overflow-hidden transition-all",
                    group.isUnresolved
                      ? "border-amber-300 shadow-sm dark:border-amber-700"
                      : group.approvedProposal
                        ? "border-emerald-300/80 dark:border-emerald-800/70"
                        : "border-muted"
                  )}
                >
                  {/* Student Focus Header */}
                  <CardHeader
                    className={cn(
                      "flex flex-col gap-2 border-b py-3.5 sm:flex-row sm:items-center sm:justify-between",
                      group.isUnresolved
                        ? "bg-amber-50/70 dark:bg-amber-950/30"
                        : group.approvedProposal
                          ? "bg-emerald-50/60 dark:bg-emerald-950/20"
                          : "bg-muted/30"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-background text-sm font-bold text-foreground shadow-xs ring-1 ring-border tabular-nums">
                        #{rowNumber}
                      </span>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2
                            className={cn(
                              "font-bold leading-tight",
                              projectorMode
                                ? "text-xl lg:text-2xl"
                                : "text-base lg:text-lg"
                            )}
                          >
                            {group.nama}
                          </h2>
                          <Badge variant="outline" className="text-xs bg-background">
                            NIS: {group.nis}
                          </Badge>
                          {group.boyong && (
                            <Badge variant="destructive" className="text-xs">
                              Boyong
                            </Badge>
                          )}
                        </div>
                        <p
                          className={cn(
                            "text-muted-foreground",
                            projectorMode ? "text-sm" : "text-xs"
                          )}
                        >
                          ID: {group.idSantri} • {group.alamat || "-"}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {group.approvedProposal ? (
                        <Badge className="bg-emerald-600 px-3 py-1 text-xs font-semibold hover:bg-emerald-600 sm:text-sm">
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          Ditetapkan ke {group.approvedProposal.cabinet.name}
                        </Badge>
                      ) : group.isUnresolved ? (
                        <Badge
                          variant="outline"
                          className="border-amber-500 bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 dark:border-amber-600 dark:bg-amber-950 dark:text-amber-200 sm:text-sm"
                        >
                          <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
                          Diperebutkan {group.proposals.length} Kabinet
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="px-3 py-1 text-xs">
                          Semua Usulan Ditolak
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  {/* Side-by-Side Cabinet Comparison Grid */}
                  <CardContent className="p-4">
                    <div
                      className={cn(
                        "grid gap-3",
                        group.proposals.length === 2
                          ? "md:grid-cols-2"
                          : "md:grid-cols-2 xl:grid-cols-3"
                      )}
                    >
                      {group.proposals.map((proposal) => {
                        const cabDetail = cabinetMap.get(proposal.cabinetId);
                        const isApprovedHere = proposal.status === "APPROVED";
                        const isRejectedHere = proposal.status === "REJECTED";
                        const isApprovedElsewhere =
                          Boolean(group.approvedProposal) && !isApprovedHere;

                        return (
                          <div
                            key={proposal.id}
                            className={cn(
                              "flex flex-col justify-between gap-3 rounded-lg border p-3.5 transition-all",
                              isApprovedHere
                                ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/40 dark:bg-emerald-950/25"
                                : isRejectedHere
                                  ? "border-dashed bg-muted/25 opacity-80"
                                  : "border-border bg-background hover:border-primary/50"
                            )}
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p
                                    className={cn(
                                      "flex items-center gap-1.5 font-bold",
                                      projectorMode ? "text-base lg:text-lg" : "text-sm lg:text-base"
                                    )}
                                  >
                                    <Building2 className="h-4 w-4 shrink-0 text-primary" />
                                    <span className="truncate">
                                      {proposal.cabinet.name}
                                    </span>
                                  </p>
                                  {cabDetail && (
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                      Ketua:{" "}
                                      {cabDetail.headName || "Belum ditentukan"}
                                    </p>
                                  )}
                                </div>

                                {cabDetail && (
                                  <Badge
                                    variant="outline"
                                    className="shrink-0 text-xs tabular-nums"
                                    title="Jumlah anggota disetujui / kuota kabinet"
                                  >
                                    <Users className="mr-1 h-3 w-3" />
                                    {cabDetail.stats.approvedCount}
                                    {cabDetail.memberQuota
                                      ? `/${cabDetail.memberQuota}`
                                      : ""}
                                  </Badge>
                                )}
                              </div>

                              <div className="space-y-1 text-xs">
                                {proposal.proposalNote ? (
                                  <p
                                    className={cn(
                                      "rounded-md bg-muted/50 px-2.5 py-1.5 italic text-foreground",
                                      projectorMode && "text-sm"
                                    )}
                                  >
                                    &ldquo;{proposal.proposalNote}&rdquo;
                                  </p>
                                ) : (
                                  <p className="text-muted-foreground">
                                    Tanpa catatan pengajuan
                                  </p>
                                )}
                                {proposal.submittedBy && (
                                  <p className="text-muted-foreground">
                                    Disetor oleh: {proposal.submittedBy.name}
                                  </p>
                                )}
                                {proposal.decisionReason && (
                                  <p className="text-muted-foreground">
                                    Keputusan: {proposal.decisionReason}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Direct Decision Buttons */}
                            {isAdmin && !data.isRatified && (
                              <div className="flex flex-wrap items-center gap-2 border-t pt-2.5">
                                {isApprovedHere ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="w-full"
                                    disabled={isAnyMutating}
                                    onClick={() =>
                                      handleCancelApproval(group, proposal)
                                    }
                                  >
                                    {isAnyMutating ? (
                                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                    )}
                                    Batalkan Penetapan
                                  </Button>
                                ) : isApprovedElsewhere ? (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="w-full"
                                    disabled={isAnyMutating}
                                    onClick={() =>
                                      handleAssignToCabinet(group, proposal)
                                    }
                                  >
                                    <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" />
                                    Pindahkan ke {proposal.cabinet.name}
                                  </Button>
                                ) : (
                                  <>
                                    <Button
                                      size="sm"
                                      className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                                      disabled={isAnyMutating}
                                      onClick={() =>
                                        handleAssignToCabinet(group, proposal)
                                      }
                                    >
                                      {isAnyMutating ? (
                                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                      )}
                                      Masuk {proposal.cabinet.name}
                                    </Button>
                                    {proposal.status === "PENDING" && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="px-2.5 text-destructive hover:text-destructive"
                                        disabled={isAnyMutating}
                                        onClick={() =>
                                          handleRejectProposal(group, proposal)
                                        }
                                        title={`Tolak usulan ${proposal.cabinet.name}`}
                                      >
                                        <XCircle className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="shrink-0 border-t pt-3">
            <DataPagination
              meta={paginated.meta}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
              itemLabel="santri ganda"
            />
          </div>
        </>
      )}
    </div>
  );
}
