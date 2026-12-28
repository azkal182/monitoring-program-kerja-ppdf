"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  ArrowLeft,
  FileSpreadsheet,
  Upload,
  Download,
  Search,
  UserPlus,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  Loader2,
  Info,
  Monitor,
  Minimize2,
} from "lucide-react";

import {
  useClearLegacyOfficers,
  useDeleteLegacyOfficer,
  useImportLegacyOfficers,
  useLegacyOfficers,
  useNominateLegacyOfficer,
  useUpdateLegacyOfficer,
  type LegacyMatchStatus,
  type LegacyOfficerFollowUpStatus,
  type LegacyOfficerItem,
} from "@/hooks/use-legacy-officers";
import { useSubmitCandidate } from "@/hooks/use-management";
import { useManagementRealtime } from "@/hooks/use-management-realtime";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useProjectorMode } from "@/hooks/use-projector-mode";
import { useConfirmation } from "@/contexts/confirmation-context";
import { PageContent } from "@/components/dashboard/page-content";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

const FOLLOW_UP_OPTIONS: {
  value: LegacyOfficerFollowUpStatus;
  label: string;
}[] = [
  { value: "BELUM_DITENTUKAN", label: "Belum Ditentukan" },
  { value: "LANJUT", label: "Lanjut" },
  { value: "BOYONG", label: "Boyong" },
  { value: "TIDAK_LANJUT", label: "Tidak Lanjut" },
];

function MatchStatusBadge({ status }: { status: LegacyMatchStatus }) {
  switch (status) {
    case "APPROVED":
      return (
        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
          <CheckCircle2 className="mr-1 h-3 w-3" />
          Sudah Disetujui
        </Badge>
      );
    case "PENDING":
      return (
        <Badge
          variant="outline"
          className="border-amber-300 text-xs text-amber-700 dark:text-amber-300"
        >
          <Clock className="mr-1 h-3 w-3" />
          Menunggu Konsolidasi
        </Badge>
      );
    case "REJECTED":
      return (
        <Badge variant="destructive" className="text-xs">
          <XCircle className="mr-1 h-3 w-3" />
          Ditolak
        </Badge>
      );
    case "CLOSED":
      return (
        <Badge variant="secondary" className="text-xs">
          Selesai / Tidak Lanjut
        </Badge>
      );
    case "UNASSIGNED":
    default:
      return (
        <Badge
          variant="outline"
          className="border-rose-300 bg-rose-50 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mr-1 h-3 w-3" />
          Belum Masuk Kandidat
        </Badge>
      );
  }
}

function FollowUpBadge({ status }: { status: LegacyOfficerFollowUpStatus }) {
  switch (status) {
    case "LANJUT":
      return (
        <Badge
          variant="outline"
          className="border-emerald-300 text-xs text-emerald-700 dark:text-emerald-300"
        >
          Lanjut
        </Badge>
      );
    case "BOYONG":
      return (
        <Badge variant="secondary" className="text-xs">
          Boyong
        </Badge>
      );
    case "TIDAK_LANJUT":
      return (
        <Badge variant="secondary" className="text-xs">
          Tidak Lanjut
        </Badge>
      );
    case "BELUM_DITENTUKAN":
    default:
      return (
        <Badge variant="outline" className="text-xs text-muted-foreground">
          Belum Ditentukan
        </Badge>
      );
  }
}

export default function PengurusLamaPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const isCoordinator = session?.user?.role === "KOORDINATOR";
  const canAccess = isAdmin || isCoordinator;
  const userDivisionId = session?.user?.divisionId;
  const { confirm } = useConfirmation();
  const { projectorMode, toggleProjectorMode } = useProjectorMode();

  const [matchFilter, setMatchFilter] = useState<LegacyMatchStatus | "ALL">(
    "UNASSIGNED"
  );
  const [followUpFilter, setFollowUpFilter] = useState<
    LegacyOfficerFollowUpStatus | "ALL"
  >("ALL");
  const [unitFilter, setUnitFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const { data, isLoading, isFetching, isError, error, refetch } =
    useLegacyOfficers({
      matchStatus: matchFilter,
      followUpStatus: followUpFilter,
      oldUnit: unitFilter,
      search: debouncedSearch,
      enabled: canAccess,
    });
  useManagementRealtime({ enabled: canAccess });

  const importMutation = useImportLegacyOfficers();
  const updateMutation = useUpdateLegacyOfficer();
  const deleteMutation = useDeleteLegacyOfficer();
  const clearMutation = useClearLegacyOfficers();
  const nominateMutation = useNominateLegacyOfficer();
  const submitCandidateMutation = useSubmitCandidate();

  // Import Dialog State
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importMode, setImportMode] = useState<"upsert" | "replace">("upsert");
  const [batchLabel, setBatchLabel] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Follow-up Edit Dialog State
  const [editTarget, setEditTarget] = useState<LegacyOfficerItem | null>(null);
  const [editFollowUpStatus, setEditFollowUpStatus] =
    useState<LegacyOfficerFollowUpStatus>("BELUM_DITENTUKAN");
  const [editFollowUpNote, setEditFollowUpNote] = useState("");

  // Quick Nominate Dialog State
  const [nominateTarget, setNominateTarget] =
    useState<LegacyOfficerItem | null>(null);
  const [nominateCabinetId, setNominateCabinetId] = useState("");
  const [nominateNote, setNominateNote] = useState("");

  const items = useMemo(() => data?.data ?? [], [data]);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const effectivePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () =>
      buildPaginatedResponse(
        items.slice(
          (effectivePage - 1) * pageSize,
          effectivePage * pageSize
        ),
        items.length,
        effectivePage,
        pageSize
      ),
    [items, effectivePage, pageSize]
  );

  const coordinatorCabinet = useMemo(() => {
    if (isAdmin || !userDivisionId) return null;
    return (
      data?.activePeriod?.memberCabinets.find(
        (c) => c.divisionId === userDivisionId
      ) ?? null
    );
  }, [isAdmin, userDivisionId, data]);

  if (session && !canAccess) {
    return (
      <PageContent title="Pendataan Pengurus Lama">
        <ErrorState
          title="Akses Dibatasi"
          description="Halaman Pendataan Pengurus Lama hanya dapat diakses oleh Admin atau Koordinator."
        />
      </PageContent>
    );
  }

  function handleExportExcel() {
    const sp = new URLSearchParams();
    if (matchFilter !== "ALL") sp.set("matchStatus", matchFilter);
    if (followUpFilter !== "ALL") sp.set("followUpStatus", followUpFilter);
    if (unitFilter !== "ALL") sp.set("oldUnit", unitFilter);
    if (searchQuery.trim()) sp.set("search", searchQuery.trim());
    const q = sp.toString();
    window.location.href = `/api/management/legacy-officers/export${q ? `?${q}` : ""}`;
  }

  async function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!importFile) {
      toast.error("Pilih file Excel (.xlsx) terlebih dahulu");
      return;
    }

    try {
      const res = await importMutation.mutateAsync({
        file: importFile,
        mode: importMode,
        batchLabel: batchLabel.trim() || undefined,
      });
      toast.success(
        `Berhasil mengimpor ${res.importedCount} data (${res.createdCount} baru, ${res.updatedCount} diperbarui${
          res.skippedRows > 0 ? `, ${res.skippedRows} baris dilewati` : ""
        }).`
      );
      setImportOpen(false);
      setImportFile(null);
      setBatchLabel("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setPage(1);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengimpor file Excel"
      );
    }
  }

  function openEditDialog(item: LegacyOfficerItem) {
    setEditTarget(item);
    setEditFollowUpStatus(item.followUpStatus);
    setEditFollowUpNote(item.followUpNote ?? "");
  }

  async function handleSaveFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;

    try {
      await updateMutation.mutateAsync({
        id: editTarget.id,
        followUpStatus: editFollowUpStatus,
        followUpNote: editFollowUpNote.trim() || null,
      });
      toast.success(`Keterangan ${editTarget.nama} berhasil disimpan`);
      setEditTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan keterangan"
      );
    }
  }

  function openNominateDialog(item: LegacyOfficerItem) {
    if (!isAdmin) {
      setNominateTarget(item);
      setNominateCabinetId(coordinatorCabinet?.id ?? "");
      setNominateNote(
        item.oldUnit ? `Pengurus lama (${item.oldUnit})` : "Pengurus lama"
      );
      return;
    }

    const memberCabinets = data?.activePeriod?.memberCabinets ?? [];
    let matchedCabinetId = memberCabinets[0]?.id ?? "";

    if (item.oldUnit && memberCabinets.length > 0) {
      const normalizedUnit = item.oldUnit
        .toLowerCase()
        .replace(/^p\.?\s+/, "")
        .replace(/^pengurus\s+/, "")
        .trim();
      const found = memberCabinets.find((cab) => {
        const cabName = cab.name.toLowerCase().trim();
        return (
          cabName === normalizedUnit ||
          cabName.includes(normalizedUnit) ||
          normalizedUnit.includes(cabName)
        );
      });
      if (found) {
        matchedCabinetId = found.id;
      }
    }

    setNominateTarget(item);
    setNominateCabinetId(matchedCabinetId);
    setNominateNote(
      item.oldUnit ? `Pengurus lama (${item.oldUnit})` : "Pengurus lama"
    );
  }

  async function handleNominateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nominateTarget) return;
    const targetCabinetId = isAdmin
      ? nominateCabinetId
      : (coordinatorCabinet?.id ?? "");
    if (!targetCabinetId) {
      toast.error(
        isAdmin
          ? "Pilih kabinet tujuan terlebih dahulu"
          : "Kabinet Anda belum terdaftar atau tidak memiliki anggota pada periode ini"
      );
      return;
    }

    try {
      if (data?.source === "PREVIOUS_PERIOD" && nominateTarget.idSantri) {
        await submitCandidateMutation.mutateAsync({
          periodId: data.activePeriod?.id,
          cabinetId: targetCabinetId,
          idSantri: nominateTarget.idSantri,
          proposalNote: nominateNote.trim() || undefined,
        });
      } else {
        await nominateMutation.mutateAsync({
          id: nominateTarget.id,
          ...(isAdmin ? { cabinetId: targetCabinetId } : {}),
          proposalNote: nominateNote.trim() || undefined,
        });
      }
      const cabName =
        (isAdmin
          ? data?.activePeriod?.memberCabinets.find(
              (c) => c.id === targetCabinetId
            )?.name
          : coordinatorCabinet?.name) ?? "kabinet tujuan";
      toast.success(
        `${nominateTarget.nama} berhasil disetor sebagai kandidat ${cabName}`
      );
      setNominateTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyetor ke kandidat"
      );
    }
  }

  async function handleDeleteOne(item: LegacyOfficerItem) {
    const confirmed = await confirm({
      title: `Hapus "${item.nama}" dari daftar pengurus lama?`,
      description:
        "Data ini hanya dihapus dari tabel referensi pengurus lama dan tidak memengaruhi data periode aktif.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync(item.id);
      toast.success(`${item.nama} dihapus dari daftar pengurus lama`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menghapus data"
      );
    }
  }

  async function handleClearAll() {
    const confirmed = await confirm({
      title: "Hapus semua data pengurus lama?",
      description:
        "Seluruh data hasil import pengurus lama beserta catatan tindak lanjutnya akan dikosongkan. Data periode aktif tetap aman.",
      confirmLabel: "Ya, Kosongkan Semua",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      const res = await clearMutation.mutateAsync();
      toast.success(res.message);
      setPage(1);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengosongkan data"
      );
    }
  }

  if (isLoading && !data) {
    return <LoadingState label="Memuat pendataan pengurus lama..." />;
  }

  if (isError) {
    return (
      <PageContent title="Pendataan Pengurus Lama">
        <ErrorState
          title="Gagal memuat data pengurus lama"
          description={
            error instanceof Error ? error.message : "Terjadi kesalahan"
          }
          onRetry={() => refetch()}
        />
      </PageContent>
    );
  }

  const summary = data?.summary;
  const activePeriod = data?.activePeriod;
  const previousPeriod = data?.previousPeriod;
  const isExcelFallback = data?.source !== "PREVIOUS_PERIOD";
  const canNominate = isAdmin
    ? Boolean(activePeriod) &&
      !activePeriod?.isRatified &&
      (activePeriod?.memberCabinets.length ?? 0) > 0
    : Boolean(activePeriod) &&
      !activePeriod?.isRatified &&
      !activePeriod?.isSubmissionLocked &&
      Boolean(coordinatorCabinet);

  return (
    <PageContent
      title="Pendataan Pengurus Lama"
      description={
        previousPeriod && activePeriod
          ? `Otomatis membandingkan anggota periode sebelumnya (${previousPeriod.name}) terhadap kandidat anggota periode aktif (${activePeriod.name}).`
          : activePeriod
            ? `Belum ada periode sebelumnya di sistem — menggunakan data terpisah hasil Import Excel terhadap kandidat anggota periode aktif (${activePeriod.name}).`
            : "Import daftar pengurus periode sebelumnya dari Excel untuk dipantau terhadap kandidat anggota periode terbaru."
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="whitespace-nowrap"
            >
              <Link href="/dashboard/kepengurusan/konsolidasi">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Rapat Konsolidasi
              </Link>
            </Button>
          ) : (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="whitespace-nowrap"
            >
              <Link href="/dashboard/kepengurusan/setoran">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Setoran Kandidat
              </Link>
            </Button>
          )}
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              variant={projectorMode ? "default" : "outline"}
              onClick={toggleProjectorMode}
              className="whitespace-nowrap"
            >
              {projectorMode ? (
                <>
                  <Minimize2 className="mr-2 h-4 w-4" />
                  Keluar Proyektor
                </>
              ) : (
                <>
                  <Monitor className="mr-2 h-4 w-4" />
                  Mode Proyektor
                </>
              )}
            </Button>
          )}
          {isAdmin && isExcelFallback && (
            <Button
              size="sm"
              onClick={() => setImportOpen(true)}
              className="whitespace-nowrap"
            >
              <Upload className="mr-2 h-4 w-4" />
              Import Excel
            </Button>
          )}
          {isAdmin && (summary?.totalTracked ?? 0) > 0 && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={handleExportExcel}
                className="whitespace-nowrap"
              >
                <Download className="mr-2 h-4 w-4" />
                Export Excel ({items.length})
              </Button>
              {isExcelFallback && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="whitespace-nowrap text-destructive hover:text-destructive"
                  onClick={handleClearAll}
                  disabled={clearMutation.isPending}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Reset Data
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      {!activePeriod && (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Belum Ada Periode Aktif</AlertTitle>
          <AlertDescription className="text-xs">
            Anda tetap dapat mengimpor data pengurus lama sekarang. Pencocokan
            otomatis dengan kandidat terbaru akan berjalan begitu periode aktif
            dibuat.
          </AlertDescription>
        </Alert>
      )}

      {(summary?.excludedLeaderCount ?? 0) > 0 && (
        <Alert className="border-sky-300 bg-sky-50/70 text-sky-900 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-200">
          <Info className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <AlertTitle>Pimpinan Periode Aktif Otomatis Dikecualikan</AlertTitle>
          <AlertDescription className="text-xs">
            Sebanyak <strong>{summary?.excludedLeaderCount}</strong> pengurus
            lama yang sudah menjabat sebagai Ketua Pondok atau Ketua Kabinet
            pada periode aktif otomatis disembunyikan agar daftar fokus pada
            calon anggota saja.
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Summary (Clickable to switch filter) */}
      <div
        className={`grid gap-3 sm:grid-cols-2 ${
          isExcelFallback ? "lg:grid-cols-6" : "lg:grid-cols-5"
        }`}
      >
        {(
          [
            {
              key: "ALL" as const,
              label: "Total Dipantau",
              value: summary?.totalTracked ?? 0,
              valueClass: "",
              cardClass: "",
            },
            {
              key: "UNASSIGNED" as const,
              label: "Belum Masuk Kandidat",
              value: summary?.unassignedCount ?? 0,
              valueClass: "text-rose-600 dark:text-rose-400",
              cardClass: "border-rose-200 dark:border-rose-900/60",
            },
            {
              key: "PENDING" as const,
              label: "Menunggu Konsolidasi",
              value: summary?.pendingCount ?? 0,
              valueClass: "text-amber-600 dark:text-amber-400",
              cardClass: "",
            },
            {
              key: "APPROVED" as const,
              label: "Sudah Disetujui",
              value: summary?.approvedCount ?? 0,
              valueClass: "text-emerald-600 dark:text-emerald-400",
              cardClass: "",
            },
            {
              key: "REJECTED" as const,
              label: "Ditolak",
              value: summary?.rejectedCount ?? 0,
              valueClass: "text-destructive",
              cardClass: "",
            },
            ...(isExcelFallback
              ? [
                  {
                    key: "CLOSED" as const,
                    label: "Selesai / Tidak Lanjut",
                    value: summary?.closedCount ?? 0,
                    valueClass: "text-muted-foreground",
                    cardClass: "",
                  },
                ]
              : []),
          ]
        ).map((kpi) => {
          const isSelected = matchFilter === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => {
                setMatchFilter(kpi.key);
                setPage(1);
              }}
              className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
            >
              <Card
                className={`h-full transition-all hover:bg-muted/30 ${kpi.cardClass} ${
                  isSelected ? "ring-2 ring-primary border-primary" : ""
                }`}
              >
                <CardHeader className="pb-2">
                  <CardDescription>{kpi.label}</CardDescription>
                  <CardTitle className={`text-2xl tabular-nums ${kpi.valueClass}`}>
                    {kpi.value}
                  </CardTitle>
                </CardHeader>
              </Card>
            </button>
          );
        })}
      </div>

      {(summary?.totalTracked ?? 0) === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="Belum ada data pengurus lama"
          description={
            isAdmin
              ? "Unggah file Excel (.xlsx) rekap pengurus lama untuk mulai memantau siapa saja yang belum masuk ke kandidat anggota terbaru."
              : "Admin belum mengunggah data pengurus periode sebelumnya."
          }
          action={
            isAdmin ? (
              <Button onClick={() => setImportOpen(true)}>
                <Upload className="mr-2 h-4 w-4" />
                Import File Excel Sekarang
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  {
                    key: "UNASSIGNED",
                    label: `Belum Masuk (${summary?.unassignedCount ?? 0})`,
                  },
                  {
                    key: "ALL",
                    label: `Semua (${summary?.totalTracked ?? 0})`,
                  },
                  {
                    key: "PENDING",
                    label: `Menunggu (${summary?.pendingCount ?? 0})`,
                  },
                  {
                    key: "APPROVED",
                    label: `Disetujui (${summary?.approvedCount ?? 0})`,
                  },
                  {
                    key: "REJECTED",
                    label: `Ditolak (${summary?.rejectedCount ?? 0})`,
                  },
                  ...(isExcelFallback
                    ? [
                        {
                          key: "CLOSED" as const,
                          label: `Selesai / Tidak Lanjut (${summary?.closedCount ?? 0})`,
                        },
                      ]
                    : []),
                ] as const
              ).map((tab) => (
                <Button
                  key={tab.key}
                  type="button"
                  size="sm"
                  variant={matchFilter === tab.key ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => {
                    setMatchFilter(tab.key);
                    setPage(1);
                  }}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari nama, NIS, unit lama, alamat..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  className="h-9 pl-8 pr-8"
                />
                {isFetching && (
                  <Loader2 className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-muted-foreground" />
                )}
              </div>

              <Select
                value={unitFilter}
                onValueChange={(value) => {
                  setUnitFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Semua Unit / Kamar Lama" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Unit / Kamar Lama</SelectItem>
                  {(data?.units ?? []).map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {isExcelFallback && (
                <Select
                  value={followUpFilter}
                  onValueChange={(value) => {
                    setFollowUpFilter(
                      value as LegacyOfficerFollowUpStatus | "ALL"
                    );
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Semua Tindak Lanjut" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Tindak Lanjut</SelectItem>
                    {FOLLOW_UP_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </CardHeader>

          <CardContent>
            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
                <p>Tidak ada pengurus lama yang sesuai dengan filter saat ini.</p>
                {(matchFilter !== "ALL" ||
                  followUpFilter !== "ALL" ||
                  unitFilter !== "ALL" ||
                  searchQuery.trim() !== "") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setMatchFilter("ALL");
                      setFollowUpFilter("ALL");
                      setUnitFilter("ALL");
                      setSearchQuery("");
                      setPage(1);
                    }}
                  >
                    Reset Semua Filter
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto lg:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12 text-center">No</TableHead>
                        <TableHead>Santri</TableHead>
                        <TableHead>Unit / Kamar Lama</TableHead>
                        <TableHead>Status Periode Baru</TableHead>
                        {isExcelFallback && (
                          <TableHead>Tindak Lanjut</TableHead>
                        )}
                        <TableHead className="text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginated.data.map((item, idx) => {
                        const rowNumber =
                          (paginated.meta.page - 1) * paginated.meta.pageSize +
                          idx +
                          1;
                        return (
                          <TableRow key={item.id}>
                            <TableCell className="text-center text-muted-foreground tabular-nums">
                              {rowNumber}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-0.5">
                                <p className="font-medium">{item.nama}</p>
                                <p className="text-xs text-muted-foreground">
                                  NIS: {item.nis}
                                  {item.alamat ? ` • ${item.alamat}` : ""}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell className="text-sm">
                              {item.oldUnit || "-"}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <MatchStatusBadge status={item.matchStatus} />
                                {item.matchedProposals.length > 0 && (
                                  <p className="text-xs text-muted-foreground">
                                    {item.matchedProposals
                                      .map((p) => {
                                        const st =
                                          p.status === "APPROVED"
                                            ? "Disetujui"
                                            : p.status === "PENDING"
                                              ? "Menunggu"
                                              : "Ditolak";
                                        return `${p.cabinetName} (${st})`;
                                      })
                                      .join(", ")}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            {isExcelFallback && (
                              <TableCell>
                                <div className="space-y-1">
                                  <FollowUpBadge status={item.followUpStatus} />
                                  {item.followUpNote && (
                                    <p className="max-w-52 truncate text-xs text-muted-foreground">
                                      {item.followUpNote}
                                    </p>
                                  )}
                                </div>
                              </TableCell>
                            )}
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                {canNominate &&
                                  (item.matchStatus === "UNASSIGNED" ||
                                    item.matchStatus === "REJECTED") && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 px-2.5 text-xs"
                                      onClick={() => openNominateDialog(item)}
                                    >
                                      <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                                      Setor
                                    </Button>
                                  )}
                                {isAdmin && isExcelFallback && (
                                  <>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 px-2 text-xs"
                                      onClick={() => openEditDialog(item)}
                                      title="Tandai keterangan tindak lanjut"
                                    >
                                      <Pencil className="mr-1 h-3.5 w-3.5" />
                                      Tandai
                                    </Button>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-8 w-8 text-destructive hover:text-destructive"
                                      onClick={() => handleDeleteOne(item)}
                                      title="Hapus dari daftar pengurus lama"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Cards */}
                <div className="grid gap-3 lg:hidden">
                  {paginated.data.map((item, idx) => {
                    const rowNumber =
                      (paginated.meta.page - 1) * paginated.meta.pageSize +
                      idx +
                      1;
                    return (
                      <div
                        key={item.id}
                        className="space-y-2.5 rounded-lg border bg-card p-3.5 text-sm"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                              #{rowNumber}
                            </span>
                            <p className="font-semibold leading-snug break-words">
                              {item.nama}
                            </p>
                          </div>
                          <p className="text-xs text-muted-foreground break-words">
                            NIS: {item.nis} • {item.oldUnit || "-"}
                          </p>
                        </div>

                        {item.matchedProposals.length > 0 && (
                          <p className="text-xs text-muted-foreground break-words">
                            Kabinet:{" "}
                            {item.matchedProposals
                              .map((p) => p.cabinetName)
                              .join(", ")}
                          </p>
                        )}

                        {isExcelFallback &&
                          (item.followUpStatus !== "BELUM_DITENTUKAN" ||
                            item.followUpNote) && (
                            <div className="flex flex-wrap items-center gap-2">
                              <FollowUpBadge status={item.followUpStatus} />
                              {item.followUpNote && (
                                <span className="text-xs text-muted-foreground break-words">
                                  {item.followUpNote}
                                </span>
                              )}
                            </div>
                          )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                          <MatchStatusBadge status={item.matchStatus} />

                          <div className="flex flex-wrap items-center gap-1.5">
                            {canNominate &&
                              (item.matchStatus === "UNASSIGNED" ||
                                item.matchStatus === "REJECTED") && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  onClick={() => openNominateDialog(item)}
                                >
                                  <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                                  Setor
                                </Button>
                              )}
                            {isAdmin && isExcelFallback && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 px-2 text-xs"
                                  onClick={() => openEditDialog(item)}
                                >
                                  <Pencil className="mr-1 h-3.5 w-3.5" />
                                  Tandai
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                  onClick={() => handleDeleteOne(item)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <DataPagination
                  meta={paginated.meta}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                  itemLabel="pengurus lama"
                  className="mt-4"
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Import Excel Dialog */}
      <Dialog
        open={importOpen}
        onOpenChange={(next) => {
          if (!next) {
            setImportFile(null);
            setBatchLabel("");
            if (fileInputRef.current) fileInputRef.current.value = "";
          }
          setImportOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
              Import Pengurus Lama dari Excel
            </DialogTitle>
            <DialogDescription>
              Mendukung file Excel (.xlsx) dengan kolom <strong>NIS</strong>,{" "}
              <strong>Nama Santri</strong>, <strong>Kamar / Unit</strong>, dan
              Alamat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleImportSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="legacy-excel-file">File Excel (.xlsx)</Label>
              <Input
                ref={fileInputRef}
                id="legacy-excel-file"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Mode Import</Label>
              <Select
                value={importMode}
                onValueChange={(v) => setImportMode(v as "upsert" | "replace")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="upsert">
                    Tambah & Perbarui (pertahankan catatan tindak lanjut)
                  </SelectItem>
                  <SelectItem value="replace">
                    Ganti Semua Data Lama (hapus data sebelumnya)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="legacy-batch-label">
                Label / Keterangan Batch (Opsional)
              </Label>
              <Input
                id="legacy-batch-label"
                placeholder="Contoh: Pengurus 2025-2026"
                value={batchLabel}
                onChange={(e) => setBatchLabel(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={importMutation.isPending}>
                {importMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Mengimpor...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    Import Sekarang
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Follow-up Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tandai Tindak Lanjut</DialogTitle>
            <DialogDescription>
              <strong>{editTarget?.nama}</strong> (NIS: {editTarget?.nis})
              {editTarget?.oldUnit ? ` — ${editTarget.oldUnit}` : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveFollowUp} className="space-y-4">
            <div className="space-y-2">
              <Label>Status Tindak Lanjut</Label>
              <div className="grid grid-cols-2 gap-2">
                {FOLLOW_UP_OPTIONS.map((opt) => (
                  <Button
                    key={opt.value}
                    type="button"
                    size="sm"
                    variant={
                      editFollowUpStatus === opt.value ? "default" : "outline"
                    }
                    className="justify-start text-xs"
                    onClick={() => setEditFollowUpStatus(opt.value)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Menandai <strong>Boyong</strong> atau{" "}
                <strong>Tidak Lanjut</strong> akan memindahkan santri keluar
                dari hitungan <em>Belum Masuk Kandidat</em>.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="followup-note">Catatan (Opsional)</Label>
              <Textarea
                id="followup-note"
                rows={3}
                placeholder="Contoh: Sudah boyong bulan lalu / Fokus kuliah / Direkomendasikan ke kabinet lain..."
                value={editFollowUpNote}
                onChange={(e) => setEditFollowUpNote(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan Keterangan"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quick Nominate Dialog */}
      <Dialog
        open={Boolean(nominateTarget)}
        onOpenChange={(open) => {
          if (!open) setNominateTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Setor ke Kandidat Periode Aktif
            </DialogTitle>
            <DialogDescription>
              <strong>{nominateTarget?.nama}</strong> (NIS:{" "}
              {nominateTarget?.nis}) akan dicocokkan ke SIDAFA berdasarkan NIS
              dan disetor sebagai kandidat anggota{" "}
              <strong>{activePeriod?.name}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleNominateSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Kabinet Tujuan</Label>
              {isAdmin ? (
                <Select
                  value={nominateCabinetId}
                  onValueChange={setNominateCabinetId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih kabinet..." />
                  </SelectTrigger>
                  <SelectContent>
                    {(activePeriod?.memberCabinets ?? []).map((cab) => (
                      <SelectItem key={cab.id} value={cab.id}>
                        {cab.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm font-medium">
                  {coordinatorCabinet?.name || "Kabinet tidak ditemukan"}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nominate-note">
                Catatan Pengajuan (Opsional)
              </Label>
              <Textarea
                id="nominate-note"
                rows={2}
                placeholder="Catatan untuk rapat konsolidasi..."
                value={nominateNote}
                onChange={(e) => setNominateNote(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setNominateTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  nominateMutation.isPending ||
                  submitCandidateMutation.isPending
                }
              >
                {nominateMutation.isPending ||
                submitCandidateMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Menyetor...
                  </>
                ) : (
                  "Setor ke Kandidat"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContent>
  );
}
