"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  UserPlus,
  Trash2,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  Users,
  ShieldCheck,
  Check,
  ChevronsUpDown,
} from "lucide-react";

import {
  useActiveCandidates,
  useDeleteCandidate,
  useSubmitCandidate,
  useUpdateManagementPeriod,
  type CandidateWithConflict,
} from "@/hooks/use-management";
import { useManagementRealtime } from "@/hooks/use-management-realtime";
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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SidafaStudentPickerDialog } from "@/components/kepengurusan/sidafa-student-picker-dialog";

function StatusBadge({ status }: { status: CandidateWithConflict["status"] }) {
  switch (status) {
    case "APPROVED":
      return (
        <Badge className="bg-emerald-600 hover:bg-emerald-600">
          <CheckCircle2 className="mr-1 h-3 w-3" />
          Disetujui
        </Badge>
      );
    case "REJECTED":
      return (
        <Badge variant="destructive">
          <XCircle className="mr-1 h-3 w-3" />
          Ditolak
        </Badge>
      );
    case "PENDING":
    default:
      return (
        <Badge
          variant="outline"
          className="border-amber-300 text-amber-700 dark:text-amber-300"
        >
          <Clock className="mr-1 h-3 w-3" />
          Menunggu Pembahasan
        </Badge>
      );
  }
}

function ConflictIndicator({
  candidate,
}: {
  candidate: CandidateWithConflict;
}) {
  const { approvedElsewhere, otherProposals, isMultipleProposal } =
    candidate.conflictInfo;

  if (approvedElsewhere) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <Badge
          variant="destructive"
          className="h-auto whitespace-normal py-0.5 text-left text-xs leading-snug"
        >
          <AlertTriangle className="mr-1 h-3 w-3 shrink-0" />
          Sudah ditetapkan di {approvedElsewhere.cabinetName}
        </Badge>
      </div>
    );
  }

  if (!isMultipleProposal) return null;

  const activeOthers = otherProposals.filter((p) => p.status === "PENDING");
  if (activeOthers.length > 0) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className="h-auto whitespace-normal border-amber-400 bg-amber-100/60 py-0.5 text-left text-xs leading-snug text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
        >
          <AlertTriangle className="mr-1 h-3 w-3 shrink-0" />
          Pengajuan ganda dengan:{" "}
          {activeOthers.map((p) => p.cabinetName).join(", ")}
        </Badge>
      </div>
    );
  }

  return (
    <div className="mt-1 text-xs text-muted-foreground">
      Pernah diajukan juga oleh:{" "}
      {otherProposals.map((p) => `${p.cabinetName} (Ditolak)`).join(", ")}
    </div>
  );
}

export default function SetoranKandidatPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const userDivisionId = session?.user?.divisionId;
  const { confirm } = useConfirmation();

  const { data, isLoading, isError, error, refetch } = useActiveCandidates();
  useManagementRealtime({ enabled: Boolean(session?.user) });
  const submitMutation = useSubmitCandidate();
  const deleteMutation = useDeleteCandidate();
  const updatePeriodMutation = useUpdateManagementPeriod();

  const [selectedCabinetId, setSelectedCabinetId] = useState<string>("");
  const [cabinetComboOpen, setCabinetComboOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const memberCabinets = useMemo(
    () => (data?.cabinets ?? []).filter((c) => c.hasMembers),
    [data]
  );

  const coordinatorCabinet = useMemo(() => {
    if (isAdmin || !data) return null;
    return (
      data.cabinets.find((c) => c.divisionId === userDivisionId) ?? null
    );
  }, [isAdmin, data, userDivisionId]);

  const effectiveCabinetId = useMemo(() => {
    if (!isAdmin) return "";
    if (
      selectedCabinetId &&
      memberCabinets.some((c) => c.id === selectedCabinetId)
    ) {
      return selectedCabinetId;
    }
    return memberCabinets[0]?.id ?? "";
  }, [isAdmin, memberCabinets, selectedCabinetId]);

  const activeCabinet = isAdmin
    ? (memberCabinets.find((c) => c.id === effectiveCabinetId) ?? null)
    : coordinatorCabinet;

  const cabinetCandidates = useMemo(() => {
    if (!data || !activeCabinet) return [];
    return data.candidates.filter((c) => c.cabinetId === activeCabinet.id);
  }, [data, activeCabinet]);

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

  async function handleToggleLock() {
    if (!data) return;
    const nextLocked = !data.isSubmissionLocked;
    const confirmed = await confirm({
      title: nextLocked
        ? "Kunci Setoran Kandidat?"
        : "Buka Kunci Setoran Kandidat?",
      description: nextLocked
        ? "Koordinator/Ketua Kabinet tidak akan bisa menambah atau menghapus setoran kandidat selama masa rapat konsolidasi."
        : "Koordinator/Ketua Kabinet dapat kembali menyetor atau mengubah daftar kandidat yang masih menunggu.",
      confirmLabel: nextLocked ? "Ya, Kunci Setoran" : "Buka Kunci",
      variant: nextLocked ? "warning" : "info",
    });
    if (!confirmed) return;

    try {
      await updatePeriodMutation.mutateAsync({
        id: data.id,
        isSubmissionLocked: nextLocked,
      });
      toast.success(
        nextLocked
          ? "Setoran kandidat berhasil dikunci"
          : "Kunci setoran kandidat dibuka"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengubah status kunci"
      );
    }
  }

  async function handleAddCandidate({
    student,
    proposalNote,
  }: {
    student: { idSantri: string; nama: string };
    proposalNote?: string;
  }) {
    if (!data || !activeCabinet) return;
    try {
      await submitMutation.mutateAsync({
        periodId: data.id,
        cabinetId: activeCabinet.id,
        idSantri: student.idSantri,
        proposalNote,
      });
      toast.success(
        `${student.nama} ditambahkan ke setoran kandidat ${activeCabinet.name}`
      );
      setPickerOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyetor kandidat"
      );
    }
  }

  async function handleDeleteCandidate(candidate: CandidateWithConflict) {
    const confirmed = await confirm({
      title: `Hapus kandidat "${candidate.nama}"?`,
      description:
        candidate.status === "APPROVED"
          ? "Kandidat ini sudah ditetapkan sebagai anggota. Menghapusnya akan mengeluarkannya dari kabinet."
          : "Kandidat akan dihapus dari daftar usulan kabinet ini.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync(candidate.id);
      toast.success(`${candidate.nama} dihapus dari daftar kandidat`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menghapus kandidat"
      );
    }
  }

  if (isLoading) {
    return <LoadingState label="Memuat data setoran kandidat..." />;
  }

  if (isError) {
    return (
      <PageContent title="Setoran Kandidat Anggota">
        <ErrorState
          title="Belum dapat memuat setoran kandidat"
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
      <PageContent title="Setoran Kandidat Anggota">
        <EmptyState
          title="Belum ada periode kepengurusan aktif"
          description="Admin perlu membuat periode kepengurusan terlebih dahulu."
        />
      </PageContent>
    );
  }

  const canModifyOwnCabinet =
    !data.isRatified &&
    Boolean(activeCabinet?.hasMembers) &&
    (isAdmin || !data.isSubmissionLocked);

  return (
    <PageContent
      title="Setoran Kandidat Anggota"
      description={`Periode Aktif: ${data.name} — Setor daftar calon anggota kabinet dari direktori santri SIDAFA sebelum Rapat Konsolidasi.`}
      actions={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {isAdmin && !data.isRatified && (
            <Button
              variant={data.isSubmissionLocked ? "outline" : "secondary"}
              onClick={handleToggleLock}
              disabled={updatePeriodMutation.isPending}
              className="w-full whitespace-nowrap sm:w-auto"
            >
              {data.isSubmissionLocked ? (
                <>
                  <Unlock className="mr-2 h-4 w-4" />
                  Buka Kunci Setoran
                </>
              ) : (
                <>
                  <Lock className="mr-2 h-4 w-4" />
                  Kunci Setoran
                </>
              )}
            </Button>
          )}

          {canModifyOwnCabinet && (
            <Button
              onClick={() => setPickerOpen(true)}
              className="w-full whitespace-nowrap sm:w-auto"
            >
              <UserPlus className="mr-2 h-4 w-4" />
              Setor Kandidat
            </Button>
          )}
        </div>
      }
    >
      {data.isRatified ? (
        <Alert className="border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <AlertTitle>Hasil Rapat Konsolidasi Telah Disahkan</AlertTitle>
          <AlertDescription className="text-xs">
            Hasil kepengurusan periode ini telah disahkan
            {data.ratifiedAt
              ? ` pada ${formatInJakarta(data.ratifiedAt, "dd MMM yyyy, HH:mm")} WIB`
              : ""}
            . Daftar kandidat tidak dapat diubah lagi kecuali Admin membuka
            revisi pengesahan.
          </AlertDescription>
        </Alert>
      ) : (
        data.isSubmissionLocked && (
          <Alert>
            <Lock className="h-4 w-4" />
            <AlertTitle>Setoran Kandidat Dikunci</AlertTitle>
            <AlertDescription>
              {isAdmin
                ? "Setoran dari Koordinator sedang dikunci untuk Rapat Konsolidasi. Sebagai Admin, Anda masih dapat menyesuaikan atau membuka kunci kapan saja."
                : "Setoran kandidat sedang dikunci oleh Admin untuk pelaksanaan Rapat Konsolidasi. Anda tetap dapat memantau status usulan dan indikator pengajuan ganda di bawah ini."}
            </AlertDescription>
          </Alert>
        )
      )}

      {/* Cabinet Selector (Admin) or Info (Koordinator) */}
      {isAdmin ? (
        memberCabinets.length === 0 ? (
          <EmptyState
            title="Belum ada kabinet yang memiliki anggota"
            description="Tambahkan kabinet dengan opsi 'Memiliki Anggota' di halaman Struktur & Periode."
          />
        ) : (
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Pilih Kabinet</CardTitle>
                <CardDescription>
                  Kelola daftar usulan kandidat anggota untuk kabinet tertentu
                </CardDescription>
              </div>
              <Popover
                open={cabinetComboOpen}
                onOpenChange={setCabinetComboOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={cabinetComboOpen}
                    className="w-full justify-between sm:w-80"
                  >
                    <span className="truncate">
                      {activeCabinet
                        ? `${activeCabinet.name} (${activeCabinet.stats.pendingCount} menunggu / ${activeCabinet.stats.approvedCount} disetujui)`
                        : "Pilih kabinet..."}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-[var(--radix-popover-trigger-width)] p-0"
                >
                  <Command>
                    <CommandInput placeholder="Cari nama kabinet / ketua..." />
                    <CommandList>
                      <CommandEmpty>Kabinet tidak ditemukan.</CommandEmpty>
                      <CommandGroup>
                        {memberCabinets.map((c) => {
                          const isSelected = c.id === effectiveCabinetId;
                          return (
                            <CommandItem
                              key={c.id}
                              value={`${c.name} ${c.headName ?? ""}`}
                              onSelect={() => {
                                setSelectedCabinetId(c.id);
                                setPage(1);
                                setCabinetComboOpen(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4 shrink-0",
                                  isSelected ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {c.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {c.stats.pendingCount} menunggu •{" "}
                                  {c.stats.approvedCount} disetujui
                                  {c.headName ? ` • ${c.headName}` : ""}
                                </p>
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </CardHeader>
          </Card>
        )
      ) : !coordinatorCabinet ? (
        <EmptyState
          title="Kabinet Anda belum terdaftar pada periode ini"
          description="Hubungi Admin untuk mendaftarkan departemen Anda sebagai kabinet pada periode kepengurusan aktif."
        />
      ) : !coordinatorCabinet.hasMembers ? (
        <EmptyState
          title={`${coordinatorCabinet.name} Tidak Memiliki Anggota`}
          description="Pada periode ini kabinet Anda ditetapkan tanpa anggota bawahan, sehingga tidak memerlukan setoran kandidat anggota."
        />
      ) : null}

      {activeCabinet && activeCabinet.hasMembers && (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Users className="h-5 w-5 text-primary" />
                  Daftar Setoran — {activeCabinet.name}
                </CardTitle>
                <CardDescription>
                  Ketua Kabinet:{" "}
                  <span className="font-medium text-foreground">
                    {activeCabinet.headName || "Belum ditetapkan"}
                  </span>
                  {activeCabinet.memberQuota
                    ? ` • Target kuota: ${activeCabinet.memberQuota} anggota`
                    : ""}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">
                  Total Usulan: {cabinetCandidates.length}
                </Badge>
                <Badge variant="secondary">
                  Disetujui: {activeCabinet.stats.approvedCount}
                </Badge>
                {activeCabinet.stats.multipleProposalCount > 0 && (
                  <Badge
                    variant="outline"
                    className="border-amber-300 text-amber-700 dark:text-amber-300"
                  >
                    {activeCabinet.stats.multipleProposalCount} Pengajuan Ganda
                  </Badge>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {cabinetCandidates.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Belum ada kandidat disetor"
                description={`Belum ada kandidat anggota yang disetorkan untuk ${activeCabinet.name}.`}
                action={
                  canModifyOwnCabinet ? (
                    <Button variant="link" onClick={() => setPickerOpen(true)}>
                      Setor kandidat pertama dari SIDAFA
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto lg:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-14 text-center">No</TableHead>
                        <TableHead>Santri</TableHead>
                        <TableHead>Catatan Pengajuan</TableHead>
                        <TableHead>Status Konsolidasi</TableHead>
                        <TableHead className="w-16 text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedCandidates.data.map((candidate, idx) => {
                        const rowNumber =
                          (paginatedCandidates.meta.page - 1) *
                            paginatedCandidates.meta.pageSize +
                          idx +
                          1;
                        const canDelete =
                          !data.isRatified &&
                          (isAdmin ||
                            (!data.isSubmissionLocked &&
                              candidate.status === "PENDING"));

                        return (
                          <TableRow key={candidate.id}>
                            <TableCell className="text-center text-muted-foreground tabular-nums">
                              {rowNumber}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium">
                                    {candidate.nama}
                                  </span>
                                  <Badge variant="outline" className="text-xs">
                                    NIS: {candidate.nis}
                                  </Badge>
                                  {candidate.boyong && (
                                    <Badge
                                      variant="destructive"
                                      className="text-xs"
                                    >
                                      Boyong
                                    </Badge>
                                  )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  ID: {candidate.idSantri} •{" "}
                                  {candidate.alamat || "-"}
                                </p>
                                <ConflictIndicator candidate={candidate} />
                              </div>
                            </TableCell>
                            <TableCell className="max-w-xs text-sm text-muted-foreground">
                              {candidate.proposalNote || "-"}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <StatusBadge status={candidate.status} />
                                {candidate.decisionReason && (
                                  <p className="text-xs text-muted-foreground">
                                    {candidate.decisionReason}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-right">
                              {canDelete && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() =>
                                    handleDeleteCandidate(candidate)
                                  }
                                  title="Hapus kandidat"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Cards */}
                <div className="grid gap-3 lg:hidden">
                  {paginatedCandidates.data.map((candidate, idx) => {
                    const rowNumber =
                      (paginatedCandidates.meta.page - 1) *
                        paginatedCandidates.meta.pageSize +
                      idx +
                      1;
                    const canDelete =
                      !data.isRatified &&
                      (isAdmin ||
                        (!data.isSubmissionLocked &&
                          candidate.status === "PENDING"));

                    return (
                      <div
                        key={candidate.id}
                        className="space-y-2.5 rounded-lg border bg-card p-3.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                              #{rowNumber}
                            </span>
                            <p className="font-semibold leading-snug break-words">
                              {candidate.nama}
                            </p>
                            {candidate.boyong && (
                              <Badge variant="destructive" className="text-[11px]">
                                Boyong
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground break-words">
                            NIS: {candidate.nis} • {candidate.alamat || "-"}
                          </p>
                        </div>

                        <ConflictIndicator candidate={candidate} />

                        {candidate.proposalNote && (
                          <p className="text-xs text-muted-foreground break-words">
                            Catatan: {candidate.proposalNote}
                          </p>
                        )}
                        {candidate.decisionReason && (
                          <p className="text-xs text-muted-foreground break-words">
                            Keputusan: {candidate.decisionReason}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                          <StatusBadge status={candidate.status} />
                          {canDelete && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs text-destructive hover:text-destructive"
                              onClick={() => handleDeleteCandidate(candidate)}
                            >
                              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                              Hapus
                            </Button>
                          )}
                        </div>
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

      {activeCabinet && (
        <SidafaStudentPickerDialog
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          title={`Setor Kandidat — ${activeCabinet.name}`}
          description="Pilih santri dari direktori SIDAFA untuk diusulkan sebagai calon anggota."
          periodId={data.id}
          cabinetId={activeCabinet.id}
          mode="candidate"
          showProposalNote={true}
          confirmLabel="Tambahkan ke Setoran"
          isSubmitting={submitMutation.isPending}
          onSelect={handleAddCandidate}
        />
      )}
    </PageContent>
  );
}
