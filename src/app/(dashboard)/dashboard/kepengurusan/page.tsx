"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Crown,
  Users,
  Plus,
  Pencil,
  Trash2,
  UserPlus,
  UserMinus,
  CheckCircle2,
  AlertCircle,
  Scale,
  Building2,
  ShieldCheck,
  Archive,
  RotateCcw,
  History,
  Search,
  FileSpreadsheet,
  Download,
  Rocket,
  ClipboardList,
  ChevronDown,
  FileText,
  ClipboardCheck,
  UserCog,
  ArrowRightLeft,
} from "lucide-react";

import {
  useActivateManagementPeriod,
  useDeletePeriodCabinet,
  useManagementPeriodDetail,
  useManagementPeriods,
  useMidtermJoin,
  useUnratifyPeriod,
  type OfficerEntrySource,
  type OfficerPositionType,
  type PeriodCabinetDetail,
} from "@/hooks/use-management";
import { useStartOperationalPeriod } from "@/hooks/use-period-state";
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
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SidafaStudentPickerDialog } from "@/components/kepengurusan/sidafa-student-picker-dialog";
import { CreatePeriodDialog } from "@/components/kepengurusan/create-period-dialog";
import { CabinetFormDialog } from "@/components/kepengurusan/cabinet-form-dialog";
import { RatifyPeriodDialog } from "@/components/kepengurusan/ratify-period-dialog";
import {
  MidtermExitDialog,
  type MidtermExitTarget,
} from "@/components/kepengurusan/midterm-exit-dialog";
import {
  TransferMemberDialog,
  type TransferMemberTarget,
} from "@/components/kepengurusan/transfer-member-dialog";

type PickerTarget =
  | { type: "leader" }
  | { type: "cabinet_head"; cabinet: PeriodCabinetDetail }
  | { type: "direct_member"; cabinet: PeriodCabinetDetail };

type HistoryFilter = "all" | "active" | "exited";

function positionLabel(pos: OfficerPositionType) {
  switch (pos) {
    case "KETUA_PONDOK":
      return "Ketua Pondok";
    case "KETUA_KABINET":
      return "Ketua Kabinet";
    case "ANGGOTA":
    default:
      return "Anggota";
  }
}

function entrySourceLabel(src: OfficerEntrySource) {
  switch (src) {
    case "KONSOLIDASI":
      return "Hasil Konsolidasi";
    case "MASUK_TENGAH_PERIODE":
      return "Masuk Tengah Periode";
    case "PENETAPAN_LANGSUNG":
      return "Penetapan Langsung";
    case "PENETAPAN_AWAL":
    default:
      return "Penetapan Awal";
  }
}

export default function KepengurusanPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const { confirm } = useConfirmation();

  const {
    data: periods,
    isLoading: periodsLoading,
    isError: periodsError,
    refetch: refetchPeriods,
  } = useManagementPeriods();

  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"structure" | "history">(
    "structure"
  );
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [historySearch, setHistorySearch] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState(10);

  const activePeriod = useMemo(
    () => periods?.find((p) => p.isActive) ?? periods?.[0] ?? null,
    [periods]
  );

  const effectivePeriodId = useMemo(() => {
    if (selectedPeriodId && periods?.some((p) => p.id === selectedPeriodId)) {
      return selectedPeriodId;
    }
    return activePeriod?.id ?? null;
  }, [selectedPeriodId, periods, activePeriod]);

  const {
    data: detail,
    isLoading: detailLoading,
    isError: detailError,
    refetch: refetchDetail,
  } = useManagementPeriodDetail(effectivePeriodId);

  const deleteCabinetMutation = useDeletePeriodCabinet();
  const activatePeriodMutation = useActivateManagementPeriod();
  const unratifyPeriodMutation = useUnratifyPeriod();
  const midtermJoinMutation = useMidtermJoin();
  const startOperationalMutation = useStartOperationalPeriod();

  const [createPeriodOpen, setCreatePeriodOpen] = useState(false);
  const [cabinetDialogOpen, setCabinetDialogOpen] = useState(false);
  const [ratifyDialogOpen, setRatifyDialogOpen] = useState(false);
  const [editingCabinet, setEditingCabinet] =
    useState<PeriodCabinetDetail | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [exitTarget, setExitTarget] = useState<MidtermExitTarget | null>(null);
  const [transferTarget, setTransferTarget] =
    useState<TransferMemberTarget | null>(null);

  const isViewingActive = Boolean(detail?.isActive);
  const canManageOfficers = isAdmin && isViewingActive;
  const canManageCabinets = isAdmin && isViewingActive && !detail?.isRatified;

  const filteredHistory = useMemo(() => {
    if (!detail) return [];
    return detail.officerHistory.filter((item) => {
      if (historyFilter === "active" && !item.isActive) return false;
      if (historyFilter === "exited" && item.isActive) return false;

      const q = historySearch.trim().toLowerCase();
      if (!q) return true;
      return (
        item.nama.toLowerCase().includes(q) ||
        item.nis.toLowerCase().includes(q) ||
        (item.cabinetName ?? "").toLowerCase().includes(q) ||
        positionLabel(item.positionType).toLowerCase().includes(q)
      );
    });
  }, [detail, historyFilter, historySearch]);

  const historyTotalPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / historyPageSize)
  );
  const effectiveHistoryPage = Math.min(historyPage, historyTotalPages);
  const paginatedHistory = useMemo(
    () =>
      buildPaginatedResponse(
        filteredHistory.slice(
          (effectiveHistoryPage - 1) * historyPageSize,
          effectiveHistoryPage * historyPageSize
        ),
        filteredHistory.length,
        effectiveHistoryPage,
        historyPageSize
      ),
    [filteredHistory, effectiveHistoryPage, historyPageSize]
  );

  const exitedCount = useMemo(
    () => detail?.officerHistory.filter((h) => !h.isActive).length ?? 0,
    [detail]
  );

  async function handlePickerSelect({
    student,
    proposalNote,
    replaceReason,
  }: {
    student: { idSantri: string; nama: string };
    proposalNote?: string;
    replaceReason?: string;
  }) {
    if (!detail || !pickerTarget) return;

    try {
      if (pickerTarget.type === "leader") {
        await midtermJoinMutation.mutateAsync({
          periodId: detail.id,
          positionType: "KETUA_PONDOK",
          idSantri: student.idSantri,
          entryNote: proposalNote,
          replaceReason: detail.leader
            ? replaceReason || `Digantikan oleh ${student.nama}`
            : undefined,
        });
        toast.success(`${student.nama} ditetapkan sebagai Ketua Pondok`);
      } else if (pickerTarget.type === "cabinet_head") {
        await midtermJoinMutation.mutateAsync({
          periodId: detail.id,
          positionType: "KETUA_KABINET",
          cabinetId: pickerTarget.cabinet.id,
          idSantri: student.idSantri,
          entryNote: proposalNote,
          replaceReason: pickerTarget.cabinet.headName
            ? replaceReason || `Digantikan oleh ${student.nama}`
            : undefined,
        });
        toast.success(
          `${student.nama} ditetapkan sebagai Ketua ${pickerTarget.cabinet.name}`
        );
      } else if (pickerTarget.type === "direct_member") {
        await midtermJoinMutation.mutateAsync({
          periodId: detail.id,
          positionType: "ANGGOTA",
          cabinetId: pickerTarget.cabinet.id,
          idSantri: student.idSantri,
          entryNote: proposalNote,
        });
        toast.success(
          `${student.nama} ditambahkan ke ${pickerTarget.cabinet.name}`
        );
      }
      setPickerTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan penetapan"
      );
    }
  }

  async function handleDeleteCabinet(cabinet: PeriodCabinetDetail) {
    const confirmed = await confirm({
      title: `Hapus kabinet "${cabinet.name}" dari periode ini?`,
      description:
        "Kabinet hanya dapat dihapus jika belum memiliki anggota yang ditetapkan. Departemen master di monitoring tidak akan ikut terhapus.",
      confirmLabel: "Ya, Hapus dari Periode",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await deleteCabinetMutation.mutateAsync(cabinet.id);
      toast.success(`Kabinet ${cabinet.name} dihapus dari periode`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus kabinet"
      );
    }
  }

  async function handleActivateSelectedPeriod() {
    if (!detail) return;
    const confirmed = await confirm({
      title: `Aktifkan kembali periode "${detail.name}"?`,
      description:
        "Periode yang sedang aktif saat ini akan otomatis dinonaktifkan.",
      confirmLabel: "Ya, Aktifkan",
      variant: "warning",
    });
    if (!confirmed) return;

    try {
      await activatePeriodMutation.mutateAsync(detail.id);
      toast.success(`Periode "${detail.name}" sekarang aktif`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengaktifkan periode"
      );
    }
  }

  async function handleUnratify() {
    if (!detail) return;
    const confirmed = await confirm({
      title: `Buka revisi pengesahan "${detail.name}"?`,
      description:
        "Status pengesahan akan dibuka kembali agar Admin dapat mengatur ulang kabinet atau keputusan Rapat Konsolidasi. Setelah selesai, silakan sahkan kembali.",
      confirmLabel: "Ya, Buka Revisi",
      variant: "warning",
    });
    if (!confirmed) return;

    try {
      await unratifyPeriodMutation.mutateAsync(detail.id);
      toast.success("Revisi pengesahan dibuka kembali");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal membuka revisi pengesahan"
      );
    }
  }

  async function handleStartOperational() {
    if (!detail) return;
    const progCount = detail.programCount ?? 0;
    const confirmed = await confirm({
      title: `Mulai operasional periode "${detail.name}"?`,
      description:
        progCount === 0
          ? "Periode ini belum memiliki Program Kerja. Anda tetap bisa memulai operasional sekarang dan mengisi Program Kerja setelahnya. Periode operasional sebelumnya (jika ada) akan diarsipkan, dan departemen yang tidak dipakai di periode ini akan otomatis dinonaktifkan."
          : `Terdapat ${progCount} Program Kerja yang siap dijalankan. Seluruh modul operasional (Jadwal, Field App, Monitoring, Deadline, Agenda, Cron) akan aktif untuk periode ini, periode operasional sebelumnya (jika ada) akan diarsipkan, dan departemen yang tidak terdaftar di periode ini akan otomatis dinonaktifkan.`,
      confirmLabel: "Ya, Mulai Operasional",
      variant: "success",
    });
    if (!confirmed) return;

    try {
      const res = await startOperationalMutation.mutateAsync(detail.id);
      toast.success(
        `Operasional "${detail.name}" resmi dimulai!${
          res.deactivatedDivisionsCount > 0
            ? ` (${res.deactivatedDivisionsCount} departemen lama dinonaktifkan)`
            : ""
        }`
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal memulai operasional periode"
      );
    }
  }

  if (periodsLoading) {
    return <LoadingState label="Memuat data kepengurusan..." />;
  }

  if (periodsError) {
    return (
      <PageContent title="Struktur & Periode Kepengurusan">
        <ErrorState
          title="Gagal memuat data periode"
          onRetry={() => refetchPeriods()}
        />
      </PageContent>
    );
  }

  if (!periods || periods.length === 0) {
    return (
      <PageContent
        title="Struktur & Periode Kepengurusan"
        description="Kelola periode aktif, Ketua Pondok, Kabinet, Anggota aktif, dan riwayat keluar/masuk pengurus."
      >
        <EmptyState
          title="Belum ada periode kepengurusan"
          description={
            isAdmin
              ? "Buat periode kepengurusan pertama untuk mulai menyusun Ketua Pondok, Kabinet, dan Konsolidasi Anggota."
              : "Admin belum membuat periode kepengurusan aktif."
          }
          action={
            isAdmin ? (
              <Button onClick={() => setCreatePeriodOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Buat Periode Pertama
              </Button>
            ) : undefined
          }
        />
        <CreatePeriodDialog
          open={createPeriodOpen}
          onOpenChange={setCreatePeriodOpen}
          hasPreviousPeriod={false}
          onCreated={(id) => setSelectedPeriodId(id)}
        />
      </PageContent>
    );
  }

  return (
    <PageContent
      title="Struktur & Periode Kepengurusan"
      description="Struktur pengurus aktif per periode (Ketua Pondok → Kabinet → Anggota) beserta riwayat masuk dan keluar."
      actions={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select
            value={effectivePeriodId ?? ""}
            onValueChange={(value) => {
              setSelectedPeriodId(value);
              setHistoryPage(1);
              setHistorySearch("");
            }}
          >
            <SelectTrigger className="w-full sm:w-60">
              <SelectValue placeholder="Pilih periode" />
            </SelectTrigger>
            <SelectContent>
              {periods.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} {p.isActive ? "(Aktif)" : "(Arsip)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {isAdmin && (
            <Button
              onClick={() => setCreatePeriodOpen(true)}
              className="w-full whitespace-nowrap sm:w-auto"
            >
              <Plus className="mr-2 h-4 w-4" />
              Periode Baru
            </Button>
          )}
        </div>
      }
    >
      {detailLoading || !detail ? (
        detailError ? (
          <ErrorState
            title="Gagal memuat detail periode"
            onRetry={() => refetchDetail()}
          />
        ) : (
          <LoadingState label="Memuat struktur periode..." />
        )
      ) : (
        <>
          {/* Period Banner & Actions */}
          <Card className="min-w-0 overflow-hidden border-primary/20">
            <CardContent className="flex min-w-0 flex-col gap-4 pt-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words text-xl font-semibold">
                    {detail.name}
                  </h2>
                  {detail.status === "OPERATIONAL" ? (
                    <Badge className="bg-emerald-600 hover:bg-emerald-600">
                      <Rocket className="mr-1 h-3 w-3" />
                      Operasional Aktif
                    </Badge>
                  ) : detail.status === "PLANNING" ? (
                    <Badge className="bg-sky-600 hover:bg-sky-600">
                      <ClipboardList className="mr-1 h-3 w-3" />
                      Masa Raker ({detail.programCount ?? 0} Program)
                    </Badge>
                  ) : detail.status === "CONSOLIDATION" ? (
                    <Badge
                      variant="outline"
                      className="border-amber-300 text-amber-700 dark:text-amber-300"
                    >
                      Masa Konsolidasi
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      <Archive className="mr-1 h-3 w-3" />
                      Arsip (Nonaktif)
                    </Badge>
                  )}
                  {detail.isRatified && (
                    <Badge
                      variant="outline"
                      className="border-emerald-300 text-emerald-700 dark:text-emerald-300"
                    >
                      <ShieldCheck className="mr-1 h-3 w-3" />
                      Pengurus Disahkan
                    </Badge>
                  )}
                  {detail.isSubmissionLocked &&
                    detail.isActive &&
                    !detail.isRatified && (
                      <Badge variant="outline">
                        Setoran Konsolidasi Dikunci
                      </Badge>
                    )}
                </div>
                {detail.description && (
                  <p className="text-sm text-muted-foreground">
                    {detail.description}
                  </p>
                )}
                {detail.isRatified && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Disahkan oleh {detail.ratifiedBy?.name ?? "Admin"}
                    {detail.ratifiedAt
                      ? ` pada ${formatInJakarta(detail.ratifiedAt, "dd MMM yyyy, HH:mm")} WIB`
                      : ""}
                    {detail.ratificationNote
                      ? ` • "${detail.ratificationNote}"`
                      : ""}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {detail.isActive && (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard/kepengurusan/setoran">
                      <UserPlus className="mr-2 h-4 w-4" />
                      Setoran Kandidat
                    </Link>
                  </Button>
                )}
                {isAdmin && detail.isActive && (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard/kepengurusan/konsolidasi">
                      <Scale className="mr-2 h-4 w-4" />
                      Rapat Konsolidasi
                    </Link>
                  </Button>
                )}
                {isAdmin && detail.isActive && (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard/kepengurusan/pengurus-lama">
                      <FileSpreadsheet className="mr-2 h-4 w-4" />
                      Pengurus Lama
                    </Link>
                  </Button>
                )}
                {isAdmin && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline">
                        <Download className="mr-2 h-4 w-4" />
                        Export PDF
                        <ChevronDown className="ml-1.5 h-3.5 w-3.5 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      <DropdownMenuLabel>
                        Pilih Dokumen PDF
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => {
                          window.location.href = `/api/management/periods/${detail.id}/structure/export`;
                        }}
                      >
                        <FileText className="mr-2 h-4 w-4 text-teal-600" />
                        <div className="flex flex-col">
                          <span className="font-medium">
                            Struktur &amp; Kuota
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Kabinet &amp; anggota (tanpa Ketua Pondok)
                          </span>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          window.location.href = `/api/management/periods/${detail.id}/attendance/export`;
                        }}
                      >
                        <ClipboardCheck className="mr-2 h-4 w-4 text-emerald-600" />
                        <div className="flex flex-col">
                          <span className="font-medium">
                            Daftar Hadir / Absensi
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Anggota aktif (tanpa Ketua Pondok &amp; Kabinet)
                          </span>
                        </div>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => {
                          window.location.href = `/api/management/periods/${detail.id}/coordinators/export`;
                        }}
                      >
                        <UserCog className="mr-2 h-4 w-4 text-muted-foreground" />
                        <div className="flex flex-col">
                          <span className="font-medium">
                            Koordinator &amp; Username
                          </span>
                          <span className="text-xs text-muted-foreground">
                            Daftar akun koordinator kabinet
                          </span>
                        </div>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                {isAdmin && detail.isActive && !detail.isRatified && (
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => setRatifyDialogOpen(true)}
                  >
                    <ShieldCheck className="mr-2 h-4 w-4" />
                    Sahkan Hasil
                  </Button>
                )}
                {detail.status === "PLANNING" && (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/programs">
                      <ClipboardList className="mr-2 h-4 w-4" />
                      Program Kerja ({detail.programCount ?? 0})
                    </Link>
                  </Button>
                )}
                {isAdmin && detail.status === "PLANNING" && (
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700"
                    onClick={handleStartOperational}
                    disabled={startOperationalMutation.isPending}
                  >
                    <Rocket className="mr-2 h-4 w-4" />
                    Mulai Operasional
                  </Button>
                )}
                {isAdmin && detail.isActive && detail.isRatified && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleUnratify}
                    disabled={unratifyPeriodMutation.isPending}
                  >
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Buka Revisi
                  </Button>
                )}
                {isAdmin && !detail.isActive && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleActivateSelectedPeriod}
                    disabled={activatePeriodMutation.isPending}
                  >
                    Aktifkan Periode Ini
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Summary KPI */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Kabinet</CardDescription>
                <CardTitle className="text-2xl">
                  {detail.summary.totalCabinets}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {detail.summary.cabinetsWithMembers} memiliki anggota •{" "}
                {detail.summary.totalCabinets -
                  detail.summary.cabinetsWithMembers}{" "}
                tanpa anggota
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Anggota Aktif</CardDescription>
                <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
                  {detail.summary.totalApprovedMembers}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Sedang aktif menjabat di kabinet
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Riwayat Keluar / Diganti</CardDescription>
                <CardTitle className="text-2xl">{exitedCount}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Tercatat pada periode ini ({detail.officerHistory.length} total
                riwayat)
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Menunggu Konsolidasi</CardDescription>
                <CardTitle className="text-2xl">
                  {detail.summary.totalPendingProposals}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {detail.summary.totalMultipleProposalStudents} santri pengajuan
                ganda
              </CardContent>
            </Card>
          </div>

          {/* Tabs: Struktur Pengurus Aktif vs Riwayat Pengurus */}
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as "structure" | "history")}
            className="space-y-4"
          >
            <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
              <TabsTrigger value="structure" className="gap-1.5 text-xs sm:gap-2 sm:text-sm">
                <Users className="h-4 w-4 shrink-0" />
                <span className="truncate">Pengurus Aktif</span>
              </TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5 text-xs sm:gap-2 sm:text-sm">
                <History className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  Riwayat ({detail.officerHistory.length})
                </span>
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: PENGURUS AKTIF */}
            <TabsContent value="structure" className="space-y-6">
              {/* Level 1: Ketua Pondok */}
              <Card className="min-w-0 overflow-hidden">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
                      <Crown className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="text-lg">Ketua Pondok</CardTitle>
                      <CardDescription>
                        Pimpinan tertinggi yang sedang aktif menjabat pada
                        periode ini
                      </CardDescription>
                    </div>
                  </div>
                  {canManageOfficers && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant={detail.leader ? "outline" : "default"}
                        onClick={() => setPickerTarget({ type: "leader" })}
                      >
                        {detail.leader
                          ? "Ganti Ketua Pondok"
                          : "Pilih Ketua Pondok"}
                      </Button>
                      {detail.leader && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setExitTarget({
                              positionType: "KETUA_PONDOK",
                              officerName: detail.leader?.nama ?? "",
                              positionLabel: "Ketua Pondok",
                            })
                          }
                        >
                          Catat Keluar
                        </Button>
                      )}
                    </div>
                  )}
                </CardHeader>
                <CardContent>
                  {detail.leader ? (
                    <div className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold">
                            {detail.leader.nama}
                          </span>
                          <Badge variant="outline">
                            NIS: {detail.leader.nis}
                          </Badge>
                          <Badge variant="secondary">
                            ID: {detail.leader.idSantri}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Alamat: {detail.leader.alamat || "-"}
                        </p>
                      </div>
                      <Badge className="w-fit bg-emerald-600 hover:bg-emerald-600">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Aktif Menjabat
                      </Badge>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                      <AlertCircle className="h-4 w-4" />
                      <span>Ketua Pondok belum ditetapkan pada periode ini.</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Level 2 & 3: Kabinet & Anggota Aktif */}
              <div className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">
                      Daftar Kabinet & Anggota Aktif
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Hanya menampilkan ketua kabinet dan anggota yang sedang
                      aktif menjabat.
                    </p>
                  </div>
                  {canManageCabinets && (
                    <Button
                      size="sm"
                      onClick={() => {
                        setEditingCabinet(null);
                        setCabinetDialogOpen(true);
                      }}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Tambah Kabinet
                    </Button>
                  )}
                </div>

                {detail.cabinets.length === 0 ? (
                  <EmptyState
                    title="Belum ada kabinet pada periode ini"
                    description="Tambahkan kabinet dari daftar departemen yang ada atau buat kabinet baru."
                    action={
                      canManageCabinets ? (
                        <Button
                          onClick={() => {
                            setEditingCabinet(null);
                            setCabinetDialogOpen(true);
                          }}
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          Tambah Kabinet
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {detail.cabinets.map((cabinet) => (
                      <Card
                        key={cabinet.id}
                        className="flex min-w-0 flex-col overflow-hidden"
                      >
                        <CardHeader className="pb-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-start gap-2">
                                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                <CardTitle className="break-words text-base leading-snug">
                                  {cabinet.name}
                                </CardTitle>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {cabinet.hasMembers ? (
                                  <Badge variant="outline" className="text-xs">
                                    Anggota Aktif: {cabinet.stats.approvedCount}
                                    {cabinet.memberQuota
                                      ? ` / ${cabinet.memberQuota}`
                                      : ""}
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="secondary"
                                    className="text-xs"
                                  >
                                    Tanpa Anggota
                                  </Badge>
                                )}
                                {cabinet.hasMembers &&
                                  cabinet.stats.pendingCount > 0 && (
                                    <Badge
                                      variant="outline"
                                      className="border-amber-300 text-xs text-amber-700 dark:text-amber-300"
                                    >
                                      {cabinet.stats.pendingCount} kandidat
                                      menunggu
                                    </Badge>
                                  )}
                              </div>
                            </div>

                            {canManageCabinets && (
                              <div className="flex shrink-0 items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => {
                                    setEditingCabinet(cabinet);
                                    setCabinetDialogOpen(true);
                                  }}
                                  title="Edit pengaturan kabinet"
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                  onClick={() => handleDeleteCabinet(cabinet)}
                                  title="Hapus kabinet dari periode"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            )}
                          </div>
                        </CardHeader>

                        <CardContent className="min-w-0 flex-1 space-y-4">
                          {/* Ketua Kabinet */}
                          <div className="min-w-0 rounded-lg border bg-muted/20 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                                Ketua Kabinet
                              </span>
                              {canManageOfficers && (
                                <div className="flex flex-wrap items-center gap-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2 text-xs"
                                    onClick={() =>
                                      setPickerTarget({
                                        type: "cabinet_head",
                                        cabinet,
                                      })
                                    }
                                  >
                                    {cabinet.headName ? "Ganti" : "Pilih Ketua"}
                                  </Button>
                                  {cabinet.headName && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                                      onClick={() =>
                                        setExitTarget({
                                          positionType: "KETUA_KABINET",
                                          cabinetId: cabinet.id,
                                          officerName: cabinet.headName ?? "",
                                          positionLabel: `Ketua ${cabinet.name}`,
                                        })
                                      }
                                    >
                                      Keluar
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>

                            {cabinet.headName ? (
                              <div className="mt-1.5 flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p className="break-words text-sm font-semibold">
                                    {cabinet.headName}
                                  </p>
                                  <p className="break-words text-xs text-muted-foreground">
                                    NIS: {cabinet.headNis} • ID:{" "}
                                    {cabinet.headIdSantri}
                                  </p>
                                </div>
                                <Badge
                                  variant="outline"
                                  className="shrink-0 border-emerald-300 text-[11px] text-emerald-700 dark:text-emerald-300"
                                >
                                  Aktif
                                </Badge>
                              </div>
                            ) : (
                              <p className="mt-1 text-xs text-muted-foreground">
                                Belum ditentukan
                              </p>
                            )}
                          </div>

                          {/* Anggota Kabinet Aktif */}
                          {cabinet.hasMembers ? (
                            <div className="min-w-0 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                  <Users className="h-3.5 w-3.5 shrink-0" />
                                  Anggota Aktif ({cabinet.members.length})
                                </span>
                                {canManageOfficers && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 shrink-0 px-2 text-xs"
                                    onClick={() =>
                                      setPickerTarget({
                                        type: "direct_member",
                                        cabinet,
                                      })
                                    }
                                  >
                                    <UserPlus className="mr-1 h-3.5 w-3.5" />
                                    {detail.isRatified
                                      ? "Tambah Susulan"
                                      : "Tambah Anggota"}
                                  </Button>
                                )}
                              </div>

                              {cabinet.members.length === 0 ? (
                                <p className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
                                  Belum ada anggota aktif.
                                </p>
                              ) : (
                                <div className="divide-y overflow-hidden rounded-md border">
                                  {cabinet.members.map((member, index) => (
                                    <div
                                      key={member.id}
                                      className="flex items-start justify-between gap-2 px-3 py-2 text-sm sm:items-center"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                            {index + 1}.
                                          </span>
                                          <span className="truncate font-medium">
                                            {member.nama}
                                          </span>
                                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                        </div>
                                        <p className="truncate text-xs text-muted-foreground">
                                          NIS: {member.nis} •{" "}
                                          {member.alamat || "-"}
                                        </p>
                                      </div>
                                      {canManageOfficers && (
                                        <div className="flex shrink-0 items-center gap-0.5">
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-muted-foreground hover:text-primary"
                                            onClick={() =>
                                              setTransferTarget({
                                                candidateId: member.id,
                                                nama: member.nama,
                                                nis: member.nis,
                                                currentCabinetId: cabinet.id,
                                                currentCabinetName:
                                                  cabinet.name,
                                                status: "APPROVED",
                                              })
                                            }
                                            title="Pindahkan ke kabinet lain"
                                          >
                                            <ArrowRightLeft className="h-3.5 w-3.5" />
                                          </Button>
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-destructive hover:text-destructive"
                                            onClick={() =>
                                              setExitTarget({
                                                positionType: "ANGGOTA",
                                                cabinetId: cabinet.id,
                                                candidateId: member.id,
                                                officerName: member.nama,
                                                positionLabel: `Anggota ${cabinet.name}`,
                                              })
                                            }
                                            title="Catat keluar / keluarkan anggota"
                                          >
                                            <UserMinus className="h-3.5 w-3.5" />
                                          </Button>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                              Kabinet ini tidak memiliki anggota bawahan (hanya
                              Ketua Kabinet).
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>

            {/* TAB 2: RIWAYAT PENGURUS */}
            <TabsContent value="history">
              <Card>
                <CardHeader className="space-y-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-lg">
                        <History className="h-5 w-5 text-primary" />
                        Riwayat Pengurus — {detail.name}
                      </CardTitle>
                      <CardDescription>
                        Seluruh rekam jejak pengurus yang aktif maupun yang
                        sudah keluar/diganti selama periode ini.
                      </CardDescription>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          {
                            key: "all",
                            label: `Semua (${detail.officerHistory.length})`,
                          },
                          {
                            key: "active",
                            label: `Aktif Menjabat (${
                              detail.officerHistory.length - exitedCount
                            })`,
                          },
                          {
                            key: "exited",
                            label: `Sudah Keluar (${exitedCount})`,
                          },
                        ] as const
                      ).map((tab) => (
                        <Button
                          key={tab.key}
                          type="button"
                          size="sm"
                          variant={
                            historyFilter === tab.key ? "default" : "outline"
                          }
                          className="h-8 text-xs"
                          onClick={() => {
                            setHistoryFilter(tab.key);
                            setHistoryPage(1);
                          }}
                        >
                          {tab.label}
                        </Button>
                      ))}
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Cari nama, NIS, kabinet..."
                        value={historySearch}
                        onChange={(e) => {
                          setHistorySearch(e.target.value);
                          setHistoryPage(1);
                        }}
                        className="h-8 pl-8"
                      />
                    </div>
                  </div>
                </CardHeader>

                <CardContent>
                  {filteredHistory.length === 0 ? (
                    <EmptyState
                      icon={History}
                      title="Belum ada catatan riwayat"
                      description="Belum ada catatan riwayat pengurus yang sesuai filter."
                    />
                  ) : (
                    <>
                      <div className="hidden overflow-x-auto lg:block">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-14 text-center">No</TableHead>
                              <TableHead>Santri</TableHead>
                              <TableHead>Jabatan & Kabinet</TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead>Masuk / Penetapan</TableHead>
                              <TableHead>Keluar / Berhenti</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {paginatedHistory.data.map((item, idx) => {
                              const rowNumber =
                                (paginatedHistory.meta.page - 1) *
                                  paginatedHistory.meta.pageSize +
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
                                      NIS: {item.nis} • ID: {item.idSantri}
                                    </p>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <div className="space-y-0.5">
                                    <p className="text-sm font-medium">
                                      {positionLabel(item.positionType)}
                                    </p>
                                    {item.cabinetName && (
                                      <p className="text-xs text-muted-foreground">
                                        Kabinet {item.cabinetName}
                                      </p>
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  {item.isActive ? (
                                    <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
                                      Aktif Menjabat
                                    </Badge>
                                  ) : (
                                    <Badge
                                      variant="secondary"
                                      className="text-xs"
                                    >
                                      Sudah Keluar
                                    </Badge>
                                  )}
                                </TableCell>
                                <TableCell className="text-xs">
                                  <p className="font-medium">
                                    {entrySourceLabel(item.entrySource)}
                                  </p>
                                  <p className="text-muted-foreground">
                                    {formatInJakarta(
                                      item.startedAt,
                                      "dd MMM yyyy, HH:mm"
                                    )}{" "}
                                    WIB
                                  </p>
                                  {item.entryNote && (
                                    <p className="mt-0.5 italic text-muted-foreground">
                                      &ldquo;{item.entryNote}&rdquo;
                                    </p>
                                  )}
                                </TableCell>
                                <TableCell className="text-xs">
                                  {item.isActive ? (
                                    <span className="text-muted-foreground">
                                      -
                                    </span>
                                  ) : (
                                    <div className="space-y-0.5">
                                      <p className="font-medium text-destructive">
                                        {item.exitReason || "Keluar"}
                                      </p>
                                      {item.endedAt && (
                                        <p className="text-muted-foreground">
                                          {formatInJakarta(
                                            item.endedAt,
                                            "dd MMM yyyy, HH:mm"
                                          )}{" "}
                                          WIB
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </TableCell>
                              </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>

                      <div className="grid gap-3 lg:hidden">
                        {paginatedHistory.data.map((item, idx) => {
                          const rowNumber =
                            (paginatedHistory.meta.page - 1) *
                              paginatedHistory.meta.pageSize +
                            idx +
                            1;
                          return (
                          <div
                            key={item.id}
                            className="space-y-2 rounded-lg border bg-card p-3.5 text-sm"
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
                                NIS: {item.nis} •{" "}
                                {positionLabel(item.positionType)}
                                {item.cabinetName
                                  ? ` (${item.cabinetName})`
                                  : ""}
                              </p>
                            </div>

                            <div className="space-y-1 border-t pt-2 text-xs text-muted-foreground">
                              <p>
                                <strong>Masuk:</strong>{" "}
                                {entrySourceLabel(item.entrySource)} •{" "}
                                {formatInJakarta(
                                  item.startedAt,
                                  "dd MMM yyyy, HH:mm"
                                )}{" "}
                                WIB
                              </p>
                              {item.entryNote && (
                                <p className="break-words">
                                  Catatan masuk: {item.entryNote}
                                </p>
                              )}
                              {!item.isActive && (
                                <p className="text-destructive break-words">
                                  <strong>Keluar:</strong>{" "}
                                  {item.exitReason || "-"}
                                  {item.endedAt
                                    ? ` (${formatInJakarta(item.endedAt, "dd MMM yyyy, HH:mm")} WIB)`
                                    : ""}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between border-t pt-2">
                              {item.isActive ? (
                                <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
                                  Aktif Menjabat
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-xs">
                                  Sudah Keluar
                                </Badge>
                              )}
                            </div>
                          </div>
                          );
                        })}
                      </div>

                      <DataPagination
                        meta={paginatedHistory.meta}
                        onPageChange={setHistoryPage}
                        onPageSizeChange={(size) => {
                          setHistoryPageSize(size);
                          setHistoryPage(1);
                        }}
                        itemLabel="riwayat"
                        className="mt-4"
                      />
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <CabinetFormDialog
            open={cabinetDialogOpen}
            onOpenChange={setCabinetDialogOpen}
            periodId={detail.id}
            existingDivisionIds={detail.cabinets.map((c) => c.divisionId)}
            cabinet={editingCabinet}
          />

          <RatifyPeriodDialog
            open={ratifyDialogOpen}
            onOpenChange={setRatifyDialogOpen}
            period={detail}
          />

          <MidtermExitDialog
            open={Boolean(exitTarget)}
            onOpenChange={(open) => {
              if (!open) setExitTarget(null);
            }}
            periodId={detail.id}
            target={exitTarget}
          />

          <TransferMemberDialog
            open={Boolean(transferTarget)}
            onOpenChange={(open) => {
              if (!open) setTransferTarget(null);
            }}
            periodId={detail.id}
            target={transferTarget}
            cabinets={detail.cabinets.map((c) => ({
              id: c.id,
              name: c.name,
              hasMembers: c.hasMembers,
              approvedCount: c.stats.approvedCount,
              memberQuota: c.memberQuota,
            }))}
          />

          <SidafaStudentPickerDialog
            open={Boolean(pickerTarget)}
            onOpenChange={(open) => {
              if (!open) setPickerTarget(null);
            }}
            title={
              pickerTarget?.type === "leader"
                ? detail.leader
                  ? "Ganti Ketua Pondok"
                  : "Pilih Ketua Pondok"
                : pickerTarget?.type === "cabinet_head"
                  ? `${pickerTarget.cabinet.headName ? "Ganti" : "Pilih"} Ketua ${pickerTarget.cabinet.name}`
                  : pickerTarget?.type === "direct_member"
                    ? `${detail.isRatified ? "Tambah Anggota Susulan" : "Tambah Anggota Langsung"} — ${pickerTarget.cabinet.name}`
                    : "Pilih Santri"
            }
            description={
              pickerTarget?.type === "direct_member"
                ? "Santri yang dipilih akan ditetapkan sebagai anggota aktif dan tercatat pada Riwayat Pengurus."
                : "Cari santri aktif non-boyong dari direktori SIDAFA. Penggantian ketua akan otomatis menutup masa jabatan ketua sebelumnya di Riwayat Pengurus."
            }
            periodId={detail.id}
            cabinetId={
              pickerTarget?.type === "direct_member"
                ? pickerTarget.cabinet.id
                : undefined
            }
            mode={
              pickerTarget?.type === "direct_member"
                ? "candidate"
                : "leader_or_head"
            }
            allowReassignRejected={pickerTarget?.type === "direct_member"}
            showProposalNote={true}
            showReplaceReason={
              (pickerTarget?.type === "leader" && Boolean(detail.leader)) ||
              (pickerTarget?.type === "cabinet_head" &&
                Boolean(pickerTarget.cabinet.headName))
            }
            replaceReasonLabel={
              pickerTarget?.type === "leader"
                ? `Alasan Penggantian Ketua Pondok (${detail.leader?.nama ?? ""})`
                : pickerTarget?.type === "cabinet_head"
                  ? `Alasan Penggantian Ketua ${pickerTarget.cabinet.name} (${pickerTarget.cabinet.headName ?? ""})`
                  : undefined
            }
            confirmLabel={
              pickerTarget?.type === "direct_member"
                ? "Tetapkan Anggota"
                : "Tetapkan Jabatan"
            }
            isSubmitting={midtermJoinMutation.isPending}
            onSelect={handlePickerSelect}
          />
        </>
      )}

      <CreatePeriodDialog
        open={createPeriodOpen}
        onOpenChange={setCreatePeriodOpen}
        hasPreviousPeriod={periods.length > 0}
        onCreated={(id) => setSelectedPeriodId(id)}
      />
    </PageContent>
  );
}
