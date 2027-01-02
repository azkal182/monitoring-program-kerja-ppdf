"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  ClipboardCheck,
  FilePlus2,
  Lock,
  Unlock,
  ShieldCheck,
  RotateCcw,
  Monitor,
  Minimize2,
  Search,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Camera,
  ListChecks,
  Target,
  TrendingUp,
  FileText,
  Rocket,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Presentation,
  LayoutList,
  CalendarClock,
  Check,
  MessageSquareText,
  SlidersHorizontal,
} from "lucide-react";
import type {
  ReportingMethod,
  RpkApprovalStatus,
  ScheduleType,
  TimingMode,
} from "@/generated/prisma/enums";
import {
  useRatifyRpk,
  useReviewRpkProgram,
  useRpkWorkspace,
  useToggleRpkLock,
  useUnratifyRpk,
  type RpkProgramItem,
} from "@/hooks/use-rpk";
import { useManagementRealtime } from "@/hooks/use-management-realtime";
import { useProjectorMode } from "@/hooks/use-projector-mode";
import { useConfirmation } from "@/contexts/confirmation-context";
import { formatInJakarta } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { FormattedText } from "@/components/shared/formatted-text";
import { RpkApproveDialog } from "@/components/rpk/rpk-approve-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type CategoryFilter = "ALL" | "DAILY" | "WEEKLY" | "MONTHLY" | "INCIDENTAL";
type StatusFilter = "ALL" | RpkApprovalStatus;
type ViewMode = "list" | "presentation";

const CATEGORY_ORDER: ScheduleType[] = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "INCIDENTAL",
  "CUSTOM",
];

const CATEGORY_LABELS: Record<ScheduleType, string> = {
  DAILY: "Harian",
  WEEKLY: "Mingguan",
  MONTHLY: "Bulanan",
  INCIDENTAL: "Insidental",
  CUSTOM: "Kustom",
};

const REPORTING_LABELS: Record<ReportingMethod, string> = {
  CHECKLIST: "Checklist / Log Rutin",
  METRIC: "Target Angka (Kuantitatif)",
  PROGRESS: "Progres / Milestone (%)",
  DOCUMENTATION: "Dokumentasi / Berita Acara",
};

const TIMING_LABELS: Record<TimingMode, string> = {
  SINGLE_CHECKIN: "1x Lapor / Check-in (Tanpa Klik Selesai)",
  START_FINISH_AUTO: "Mulai Sesi + Auto-Save & Auto-Close",
  DEADLINE_TIME: "Batas Jam (Deadline Jam)",
  DEADLINE_DATE: "Batas Tanggal Saja (23:59 WIB)",
  FLEXIBLE: "Fleksibel / Insidental",
};

const DAY_NAMES = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function getProgramSlots(p: RpkProgramItem) {
  if (Array.isArray(p.scheduleSlots) && p.scheduleSlots.length > 0) {
    return p.scheduleSlots;
  }
  if (p.scheduleTime) {
    return [{ label: "", time: p.scheduleTime }];
  }
  return [];
}

function formatScheduleDays(p: RpkProgramItem): string {
  if (p.scheduleType === "DAILY" || p.scheduleType === "WEEKLY") {
    if (p.scheduleDays.length === 7) return "Setiap hari";
    if (p.scheduleDays.length > 0) {
      return p.scheduleDays.map((d) => DAY_NAMES[d] ?? d).join(", ");
    }
  }
  if (p.scheduleType === "MONTHLY" && p.scheduleMonthDays.length > 0) {
    return `Setiap tanggal ${p.scheduleMonthDays.join(", ")}`;
  }
  if (p.scheduleType === "INCIDENTAL") {
    return "Sesuai kebutuhan / agenda";
  }
  return "Fleksibel";
}

function ReportingIcon({
  method,
  className,
}: {
  method: ReportingMethod;
  className?: string;
}) {
  switch (method) {
    case "CHECKLIST":
      return <ListChecks className={cn("h-4 w-4 text-teal-600", className)} />;
    case "METRIC":
      return <Target className={cn("h-4 w-4 text-sky-600", className)} />;
    case "PROGRESS":
      return (
        <TrendingUp className={cn("h-4 w-4 text-violet-600", className)} />
      );
    case "DOCUMENTATION":
    default:
      return <FileText className={cn("h-4 w-4 text-amber-600", className)} />;
  }
}

function StatusBadge({ status }: { status: RpkApprovalStatus }) {
  switch (status) {
    case "APPROVED":
      return (
        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
          <CheckCircle2 className="mr-1 h-3 w-3" />
          Disetujui
        </Badge>
      );
    case "REVISION_NEEDED":
      return (
        <Badge
          variant="outline"
          className="border-amber-400 bg-amber-100 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-300"
        >
          <AlertTriangle className="mr-1 h-3 w-3" />
          Perlu Revisi
        </Badge>
      );
    case "REJECTED":
      return (
        <Badge variant="destructive" className="text-xs">
          <XCircle className="mr-1 h-3 w-3" />
          Ditolak
        </Badge>
      );
    case "PENDING":
    default:
      return (
        <Badge variant="outline" className="text-xs">
          <Clock className="mr-1 h-3 w-3" />
          Menunggu
        </Badge>
      );
  }
}

export default function RpkPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const isCoordinator = session?.user?.role === "KOORDINATOR";
  const userDivisionId = session?.user?.divisionId ?? undefined;
  const { confirm } = useConfirmation();
  const { projectorMode, toggleProjectorMode } = useProjectorMode();

  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(
    null
  );
  const [cabinetSearch, setCabinetSearch] = useState("");
  const [programSearch, setProgramSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [slideIndex, setSlideIndex] = useState(0);

  const [approveTarget, setApproveTarget] = useState<RpkProgramItem | null>(
    null
  );
  const [reviewTarget, setReviewTarget] = useState<{
    program: RpkProgramItem;
    status: "REVISION_NEEDED" | "REJECTED";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [ratifyDialogOpen, setRatifyDialogOpen] = useState(false);
  const [ratifyNote, setRatifyNote] = useState("");

  const { data, isLoading, isError, refetch } =
    useRpkWorkspace(selectedPeriodId);
  const { status: realtimeStatus } = useManagementRealtime({
    enabled: Boolean(isAdmin || isCoordinator),
  });

  const reviewMutation = useReviewRpkProgram();
  const toggleLockMutation = useToggleRpkLock();
  const ratifyMutation = useRatifyRpk();
  const unratifyMutation = useUnratifyRpk();

  const period = data?.period ?? null;
  const cabinets = useMemo(() => data?.cabinets ?? [], [data?.cabinets]);
  const programs = useMemo(() => data?.programs ?? [], [data?.programs]);

  const effectiveDivisionId = useMemo(() => {
    if (
      selectedDivisionId &&
      cabinets.some((c) => c.divisionId === selectedDivisionId)
    ) {
      return selectedDivisionId;
    }
    if (
      isCoordinator &&
      userDivisionId &&
      cabinets.some((c) => c.divisionId === userDivisionId)
    ) {
      return userDivisionId;
    }
    return cabinets[0]?.divisionId ?? null;
  }, [selectedDivisionId, cabinets, isCoordinator, userDivisionId]);

  const activeCabinetIndex = useMemo(
    () => cabinets.findIndex((c) => c.divisionId === effectiveDivisionId),
    [cabinets, effectiveDivisionId]
  );

  const activeCabinet =
    activeCabinetIndex >= 0 ? cabinets[activeCabinetIndex] : null;

  const filteredCabinets = useMemo(() => {
    const q = cabinetSearch.trim().toLowerCase();
    if (!q) return cabinets;
    return cabinets.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.headName ?? "").toLowerCase().includes(q)
    );
  }, [cabinets, cabinetSearch]);

  const filteredPrograms = useMemo(() => {
    const list = programs.filter((p) => {
      if (effectiveDivisionId && p.divisionId !== effectiveDivisionId) {
        return false;
      }
      if (categoryFilter !== "ALL" && p.scheduleType !== categoryFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && p.rpkStatus !== statusFilter) {
        return false;
      }
      const q = programSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.mechanism ?? "").toLowerCase().includes(q) ||
        (p.targetOutcome ?? "").toLowerCase().includes(q)
      );
    });

    return [...list].sort(
      (a, b) =>
        CATEGORY_ORDER.indexOf(a.scheduleType) -
        CATEGORY_ORDER.indexOf(b.scheduleType)
    );
  }, [
    programs,
    effectiveDivisionId,
    categoryFilter,
    statusFilter,
    programSearch,
  ]);

  const groupedPrograms = useMemo(() => {
    const groups: Array<{ category: ScheduleType; items: RpkProgramItem[] }> =
      [];
    for (const cat of CATEGORY_ORDER) {
      const items = filteredPrograms.filter((p) => p.scheduleType === cat);
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    }
    return groups;
  }, [filteredPrograms]);

  const safeSlideIndex =
    filteredPrograms.length === 0
      ? 0
      : Math.min(slideIndex, filteredPrograms.length - 1);
  const currentSlideProgram = filteredPrograms[safeSlideIndex] ?? null;

  useEffect(() => {
    if (viewMode !== "presentation" || filteredPrograms.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        setSlideIndex((i) => Math.min(i + 1, filteredPrograms.length - 1));
      } else if (e.key === "ArrowLeft") {
        setSlideIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode, filteredPrograms.length]);

  function selectDivision(divisionId: string) {
    setSelectedDivisionId(divisionId);
    setSlideIndex(0);
  }

  function openInPresentation(programId: string) {
    const idx = filteredPrograms.findIndex((p) => p.id === programId);
    setSlideIndex(idx >= 0 ? idx : 0);
    setViewMode("presentation");
  }

  async function handleResetPending(program: RpkProgramItem) {
    try {
      await reviewMutation.mutateAsync({
        id: program.id,
        status: "PENDING",
        reviewNote: null,
      });
      toast.success(`"${program.name}" dikembalikan ke status Menunggu`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengubah status"
      );
    }
  }

  async function handleConfirmReviewNote(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      await reviewMutation.mutateAsync({
        id: reviewTarget.program.id,
        status: reviewTarget.status,
        reviewNote: reviewNote.trim(),
      });
      toast.success(
        reviewTarget.status === "REVISION_NEEDED"
          ? `Catatan revisi dikirim untuk "${reviewTarget.program.name}"`
          : `"${reviewTarget.program.name}" ditolak`
      );
      setReviewTarget(null);
      setReviewNote("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan keputusan"
      );
    }
  }

  async function handleToggleLock() {
    if (!period) return;
    try {
      await toggleLockMutation.mutateAsync({
        periodId: period.id,
        isRpkSubmissionLocked: !period.isRpkSubmissionLocked,
      });
      toast.success(
        period.isRpkSubmissionLocked
          ? "Setoran draf RPK dibuka kembali"
          : "Setoran draf RPK dikunci untuk pembahasan"
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengubah status kunci"
      );
    }
  }

  async function handleRatify(e: React.FormEvent) {
    e.preventDefault();
    if (!period) return;
    try {
      await ratifyMutation.mutateAsync({
        periodId: period.id,
        rpkRatificationNote: ratifyNote.trim() || undefined,
      });
      toast.success("Rapat Program Kerja (RPK) resmi disahkan!");
      setRatifyDialogOpen(false);
      setRatifyNote("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengesahkan RPK"
      );
    }
  }

  async function handleUnratify() {
    if (!period) return;
    const ok = await confirm({
      title: `Buka revisi pengesahan RPK "${period.name}"?`,
      description:
        "Status pengesahan RPK akan dibuka kembali agar Admin dapat mengubah keputusan atau menerima revisi program kerja.",
      confirmLabel: "Ya, Buka Revisi",
      variant: "warning",
    });
    if (!ok) return;

    try {
      await unratifyMutation.mutateAsync(period.id);
      toast.success("Revisi pengesahan RPK dibuka kembali");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membuka revisi RPK"
      );
    }
  }

  if (!isAdmin && !isCoordinator) {
    return (
      <PageContent title="Rapat Program Kerja (RPK)">
        <EmptyState
          title="Akses Terbatas"
          description="Halaman RPK hanya dapat diakses oleh Admin dan Koordinator divisi."
        />
      </PageContent>
    );
  }

  if (isLoading) {
    return <LoadingState label="Memuat data Rapat Program Kerja (RPK)..." />;
  }

  if (isError || !data) {
    return (
      <PageContent title="Rapat Program Kerja (RPK)">
        <ErrorState title="Gagal memuat data RPK" onRetry={() => refetch()} />
      </PageContent>
    );
  }

  if (!period) {
    return (
      <PageContent title="Rapat Program Kerja (RPK)">
        <EmptyState
          title="Belum ada periode kepengurusan"
          description="Buat periode kepengurusan terlebih dahulu di menu Struktur & Periode."
        />
      </PageContent>
    );
  }

  const { summary } = data;
  const fullWidthMode = projectorMode || viewMode === "presentation";

  return (
    <PageContent
      title={
        projectorMode ? `RPK — ${period.name}` : "Rapat Program Kerja (RPK)"
      }
      description={
        projectorMode
          ? undefined
          : "Ruang pembahasan & presentasi RPK. Klik program mana saja untuk menampilkan layar presentasi penuh dan menetapkan model pelaporan."
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={cn(
              "gap-1.5 text-xs",
              realtimeStatus === "live"
                ? "border-emerald-300 text-emerald-700 dark:text-emerald-300"
                : "text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                realtimeStatus === "live"
                  ? "bg-emerald-500"
                  : "bg-amber-500 animate-pulse"
              )}
            />
            {realtimeStatus === "live" ? "Live" : "Menyambung..."}
          </Badge>

          {!projectorMode && (
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/rpk/setoran">
                <FilePlus2 className="mr-1.5 h-4 w-4" />
                Setor Draf RPK
              </Link>
            </Button>
          )}

          <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "list" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setViewMode("list")}
            >
              <LayoutList className="mr-1.5 h-3.5 w-3.5" />
              Daftar Ringkas
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "presentation" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => {
                setViewMode("presentation");
                setSlideIndex(0);
              }}
            >
              <Presentation className="mr-1.5 h-3.5 w-3.5" />
              Presentasi
            </Button>
          </div>

          <Button
            size="sm"
            variant={projectorMode ? "default" : "outline"}
            onClick={toggleProjectorMode}
          >
            {projectorMode ? (
              <>
                <Minimize2 className="mr-1.5 h-4 w-4" />
                Keluar Proyektor
              </>
            ) : (
              <>
                <Monitor className="mr-1.5 h-4 w-4" />
                Mode Proyektor
              </>
            )}
          </Button>

          {isAdmin && !period.isRpkRatified && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={handleToggleLock}
                disabled={toggleLockMutation.isPending}
              >
                {period.isRpkSubmissionLocked ? (
                  <>
                    <Unlock className="mr-1.5 h-4 w-4" />
                    Buka Setoran
                  </>
                ) : (
                  <>
                    <Lock className="mr-1.5 h-4 w-4" />
                    Kunci Setoran
                  </>
                )}
              </Button>
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700"
                onClick={() => setRatifyDialogOpen(true)}
              >
                <ShieldCheck className="mr-1.5 h-4 w-4" />
                Sahkan RPK
              </Button>
            </>
          )}

          {isAdmin && period.isRpkRatified && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={handleUnratify}
                disabled={unratifyMutation.isPending}
              >
                <RotateCcw className="mr-1.5 h-4 w-4" />
                Buka Revisi RPK
              </Button>
              {period.status === "PLANNING" && (
                <Button
                  asChild
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  <Link href="/dashboard/kepengurusan">
                    <Rocket className="mr-1.5 h-4 w-4" />
                    Mulai Operasional
                  </Link>
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      {/* Top Bar: Compact Bar in Presentation/Projector, or KPI Cards in Normal Mode */}
      {fullWidthMode ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-2.5 text-sm">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Divisi Siap:{" "}
              <strong
                className={
                  summary.cabinetsReady === summary.totalCabinets &&
                  summary.totalCabinets > 0
                    ? "text-emerald-600"
                    : "text-amber-600"
                }
              >
                {summary.cabinetsReady}/{summary.totalCabinets}
              </strong>
            </span>
            <span>
              Disetujui:{" "}
              <strong className="text-emerald-600">
                {summary.approvedCount}
              </strong>
            </span>
            <span>
              Menunggu:{" "}
              <strong className="text-sky-600">{summary.pendingCount}</strong>
            </span>
            <span>
              Revisi:{" "}
              <strong className="text-amber-600">
                {summary.revisionCount}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={activeCabinetIndex <= 0}
              onClick={() =>
                activeCabinetIndex > 0 &&
                selectDivision(cabinets[activeCabinetIndex - 1].divisionId)
              }
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Select
              value={effectiveDivisionId ?? ""}
              onValueChange={selectDivision}
            >
              <SelectTrigger className="h-8 w-56 bg-background text-xs font-medium sm:w-72">
                <SelectValue placeholder="Pilih divisi..." />
              </SelectTrigger>
              <SelectContent>
                {cabinets.map((c, idx) => (
                  <SelectItem key={c.divisionId} value={c.divisionId}>
                    {idx + 1}. {c.name} ({c.approved} sah / {c.total})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={
                activeCabinetIndex < 0 ||
                activeCabinetIndex >= cabinets.length - 1
              }
              onClick={() =>
                activeCabinetIndex < cabinets.length - 1 &&
                selectDivision(cabinets[activeCabinetIndex + 1].divisionId)
              }
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        <>
          {period.isRpkRatified && (
            <Alert className="border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-emerald-800 dark:text-emerald-300">
                RPK Periode {period.name} Sudah Disahkan
              </AlertTitle>
              <AlertDescription className="text-xs text-emerald-700 dark:text-emerald-300/90">
                Disahkan oleh {period.rpkRatifiedBy?.name ?? "Admin"}
                {period.rpkRatifiedAt
                  ? ` pada ${formatInJakarta(period.rpkRatifiedAt, "dd MMM yyyy, HH:mm")} WIB`
                  : ""}
                {period.rpkRatificationNote
                  ? ` • "${period.rpkRatificationNote}"`
                  : ""}
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2 pt-4">
                <CardDescription className="text-xs">
                  Divisi Siap (Min. 1 Proker)
                </CardDescription>
                <CardTitle
                  className={cn(
                    "text-2xl",
                    summary.cabinetsReady === summary.totalCabinets &&
                      summary.totalCabinets > 0
                      ? "text-emerald-600"
                      : "text-amber-600"
                  )}
                >
                  {summary.cabinetsReady} / {summary.totalCabinets}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2 pt-4">
                <CardDescription className="text-xs">
                  Total Usulan
                </CardDescription>
                <CardTitle className="text-2xl">
                  {summary.totalPrograms}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2 pt-4">
                <CardDescription className="text-xs">Disetujui</CardDescription>
                <CardTitle className="text-2xl text-emerald-600">
                  {summary.approvedCount}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2 pt-4">
                <CardDescription className="text-xs">
                  Menunggu / Revisi
                </CardDescription>
                <CardTitle className="text-2xl text-amber-600">
                  {summary.pendingCount} / {summary.revisionCount}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>
        </>
      )}

      {/* Main Content Layout */}
      <div
        className={cn(
          "grid gap-4",
          fullWidthMode ? "grid-cols-1" : "lg:grid-cols-12"
        )}
      >
        {/* Left Division Sidebar (only in normal list mode) */}
        {!fullWidthMode && (
          <Card className="flex flex-col lg:col-span-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-240px)]">
            <CardHeader className="shrink-0 space-y-2.5 pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="h-4 w-4 text-primary" />
                  Divisi ({cabinets.length})
                </CardTitle>
                {data.periods.length > 1 && (
                  <Select
                    value={period.id}
                    onValueChange={(val) => {
                      setSelectedPeriodId(val);
                      setSelectedDivisionId(null);
                      setSlideIndex(0);
                    }}
                  >
                    <SelectTrigger className="h-7 w-28 text-[11px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {data.periods.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari divisi..."
                  value={cabinetSearch}
                  onChange={(e) => setCabinetSearch(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="min-h-0 flex-1 space-y-2 overflow-y-auto pt-0">
              {filteredCabinets.map((cab, idx) => {
                const isSelected = cab.divisionId === effectiveDivisionId;
                return (
                  <button
                    key={cab.cabinetId}
                    type="button"
                    onClick={() => selectDivision(cab.divisionId)}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-colors",
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "hover:bg-muted/50"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {idx + 1}. {cab.name}
                        </p>
                        {cab.headName && (
                          <p className="truncate text-xs text-muted-foreground">
                            Ketua: {cab.headName}
                          </p>
                        )}
                      </div>
                      {cab.meetsMinimum ? (
                        <Badge className="shrink-0 bg-emerald-600 hover:bg-emerald-600 text-[10px]">
                          {cab.approved} Sah
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="shrink-0 border-amber-300 text-[10px] text-amber-700"
                        >
                          Belum Sah
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                        Total: {cab.total}
                      </span>
                      {cab.pending > 0 && (
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                          {cab.pending} menunggu
                        </span>
                      )}
                      {cab.revisionNeeded > 0 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          {cab.revisionNeeded} revisi
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Main Workspace */}
        <div
          className={cn(
            "min-w-0 space-y-4",
            fullWidthMode ? "col-span-1" : "lg:col-span-9"
          )}
        >
          {/* Division Header + Filter Bar */}
          <Card>
            <CardHeader className="space-y-3 pb-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <CardTitle
                    className={cn(
                      "flex items-center gap-2",
                      fullWidthMode ? "text-xl sm:text-2xl" : "text-lg"
                    )}
                  >
                    <ClipboardCheck className="h-5 w-5 shrink-0 text-primary" />
                    <span className="break-words">
                      {activeCabinet?.name ?? "Pilih Divisi"}
                    </span>
                  </CardTitle>
                  {activeCabinet && (
                    <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
                      {activeCabinet.headName && (
                        <span>
                          Ketua:{" "}
                          <strong className="text-foreground">
                            {activeCabinet.headName}
                          </strong>
                        </span>
                      )}
                      <span>
                        Harian: <strong>{activeCabinet.byCategory.DAILY}</strong>
                      </span>
                      <span>
                        Mingguan:{" "}
                        <strong>{activeCabinet.byCategory.WEEKLY}</strong>
                      </span>
                      <span>
                        Bulanan:{" "}
                        <strong>{activeCabinet.byCategory.MONTHLY}</strong>
                      </span>
                      <span>
                        Insidental:{" "}
                        <strong>{activeCabinet.byCategory.INCIDENTAL}</strong>
                      </span>
                    </CardDescription>
                  )}
                </div>

                {viewMode === "list" && filteredPrograms.length > 0 && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSlideIndex(0);
                      setViewMode("presentation");
                    }}
                  >
                    <Presentation className="mr-1.5 h-4 w-4" />
                    Mulai Presentasi Divisi
                  </Button>
                )}
              </div>

              <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "ALL", label: "Semua" },
                      { key: "DAILY", label: "Harian" },
                      { key: "WEEKLY", label: "Mingguan" },
                      { key: "MONTHLY", label: "Bulanan" },
                      { key: "INCIDENTAL", label: "Insidental" },
                    ] as const
                  ).map((cat) => (
                    <Button
                      key={cat.key}
                      type="button"
                      size="sm"
                      variant={
                        categoryFilter === cat.key ? "default" : "outline"
                      }
                      className="h-7 px-2.5 text-xs"
                      onClick={() => {
                        setCategoryFilter(cat.key);
                        setSlideIndex(0);
                      }}
                    >
                      {cat.label}
                    </Button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Select
                    value={statusFilter}
                    onValueChange={(v) => {
                      setStatusFilter(v as StatusFilter);
                      setSlideIndex(0);
                    }}
                  >
                    <SelectTrigger className="h-8 w-36 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">Semua Status</SelectItem>
                      <SelectItem value="PENDING">Menunggu</SelectItem>
                      <SelectItem value="REVISION_NEEDED">
                        Perlu Revisi
                      </SelectItem>
                      <SelectItem value="APPROVED">Disetujui</SelectItem>
                      <SelectItem value="REJECTED">Ditolak</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="relative flex-1 sm:w-44">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Cari program..."
                      value={programSearch}
                      onChange={(e) => {
                        setProgramSearch(e.target.value);
                        setSlideIndex(0);
                      }}
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
          </Card>

          {/* Content Area: Presentation Slide vs Compact Scannable List */}
          {filteredPrograms.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center text-sm text-muted-foreground">
                <p>Belum ada program kerja RPK pada filter ini.</p>
                <Button asChild size="sm" variant="outline">
                  <Link href="/dashboard/rpk/setoran">
                    <FilePlus2 className="mr-1.5 h-4 w-4" />
                    Buka Halaman Setoran Draf RPK
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : viewMode === "presentation" && currentSlideProgram ? (
            <div className="space-y-4">
              {/* Slide Navigator */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-4 py-2.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safeSlideIndex <= 0}
                  onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Program Sebelumnya
                </Button>

                <div className="flex items-center gap-2 text-sm font-medium">
                  <span>
                    Program{" "}
                    <strong>
                      {safeSlideIndex + 1} / {filteredPrograms.length}
                    </strong>
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    (Panah ← / → di keyboard)
                  </span>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safeSlideIndex >= filteredPrograms.length - 1}
                  onClick={() =>
                    setSlideIndex((i) =>
                      Math.min(filteredPrograms.length - 1, i + 1)
                    )
                  }
                >
                  Program Berikutnya
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>

              {/* Full Presentation Slide Card */}
              {(() => {
                const prog = currentSlideProgram;
                const slots = getProgramSlots(prog);
                const checklist = Array.isArray(prog.checklistItems)
                  ? prog.checklistItems
                  : [];

                return (
                  <article className="space-y-5 rounded-xl border bg-card p-5 sm:p-7">
                    <div className="space-y-2.5 border-b pb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          #{safeSlideIndex + 1}
                        </Badge>
                        <Badge variant="secondary" className="px-2.5 py-1 text-xs">
                          Kategori {CATEGORY_LABELS[prog.scheduleType]}
                        </Badge>
                        <StatusBadge status={prog.rpkStatus} />
                        {prog.reportingConfigured ? (
                          <Badge
                            variant="outline"
                            className="border-teal-300 bg-teal-50 text-xs text-teal-800 dark:bg-teal-950/40 dark:text-teal-300"
                          >
                            <ReportingIcon
                              method={prog.reportingMethod}
                              className="mr-1 h-3.5 w-3.5"
                            />
                            {REPORTING_LABELS[prog.reportingMethod]}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-amber-300 text-xs text-amber-700"
                          >
                            Model Laporan: Belum Ditetapkan Rapat
                          </Badge>
                        )}
                      </div>

                      <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                        {prog.name}
                      </h2>
                    </div>

                    {/* 2-column Big Readable Substance */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-lg border bg-background p-4 sm:p-5">
                        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Mekanisme Pelaksanaan
                        </p>
                        <FormattedText
                          text={prog.mechanism}
                          className="text-base sm:text-lg"
                        />
                      </div>

                      <div className="rounded-lg border bg-background p-4 sm:p-5">
                        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          Target Capaian
                        </p>
                        <FormattedText
                          text={prog.targetOutcome}
                          className="text-base sm:text-lg"
                        />
                        {prog.reportingConfigured &&
                          prog.reportingMethod === "METRIC" &&
                          prog.targetMetricValue != null && (
                            <div className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-sky-50 px-3 py-1.5 text-sm font-semibold text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                              <Target className="h-4 w-4" />
                              Target Terukur: {prog.targetMetricValue}{" "}
                              {prog.targetMetricUnit}
                            </div>
                          )}
                      </div>
                    </div>

                    {/* Schedule & Reporting Config Row */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-lg border bg-background p-4">
                        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          <CalendarClock className="h-4 w-4" />
                          Waktu Pelaksanaan &amp; Shift
                        </p>
                        <p className="text-base font-medium">
                          {formatScheduleDays(prog)}
                        </p>
                        {slots.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {slots.map((s, sIdx) => (
                              <Badge
                                key={sIdx}
                                variant="secondary"
                                className="px-2.5 py-1 text-xs"
                              >
                                {s.label ? `${s.label}: ` : ""}
                                {s.time} WIB
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg border bg-background p-4">
                        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                          <SlidersHorizontal className="h-4 w-4" />
                          Keputusan Model Pelaporan (Ketua / Admin)
                        </p>
                        {!prog.reportingConfigured ? (
                          <p className="text-sm text-amber-700 dark:text-amber-300">
                            Belum ditetapkan. Admin/Ketua menetapkan metode
                            laporan, mode waktu, toleransi telat, dan aturan
                            bukti saat mengklik <strong>Tetapkan &amp; Setujui</strong>.
                          </p>
                        ) : (
                          <div className="space-y-2 text-sm">
                            <p className="font-semibold">
                              {REPORTING_LABELS[prog.reportingMethod]}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Mode Waktu: {TIMING_LABELS[prog.timingMode]} •
                              Toleransi Telat: {prog.graceMinutes} menit
                              {prog.requireLiveCamera && " • Wajib Kamera Langsung"}
                            </p>
                            {prog.reportingMethod === "CHECKLIST" &&
                              checklist.length > 0 && (
                                <ul className="mt-2 space-y-1">
                                  {checklist.map((item, i) => (
                                    <li
                                      key={i}
                                      className="flex items-start gap-2 text-sm"
                                    >
                                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                                      <span>{item}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                          </div>
                        )}
                      </div>
                    </div>

                    {prog.description && (
                      <div className="rounded-lg border border-dashed bg-muted/20 p-4">
                        <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                          <MessageSquareText className="h-3.5 w-3.5" />
                          Catatan Tambahan
                        </p>
                        <p className="whitespace-pre-line text-sm">
                          {prog.description}
                        </p>
                      </div>
                    )}

                    {prog.rpkReviewNote && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        <strong>Catatan Keputusan RPK:</strong>{" "}
                        {prog.rpkReviewNote}
                      </div>
                    )}

                    {/* Admin Decision Controls */}
                    {isAdmin && !period.isRpkRatified && (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            className="bg-emerald-600 hover:bg-emerald-700"
                            onClick={() => setApproveTarget(prog)}
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            {prog.rpkStatus === "APPROVED"
                              ? "Ubah Model Laporan"
                              : "Tetapkan Model Laporan & Setujui"}
                          </Button>
                          <Button
                            variant="outline"
                            className="border-amber-300 text-amber-700"
                            onClick={() => {
                              setReviewTarget({
                                program: prog,
                                status: "REVISION_NEEDED",
                              });
                              setReviewNote(prog.rpkReviewNote ?? "");
                            }}
                          >
                            <AlertTriangle className="mr-1.5 h-4 w-4" />
                            Minta Revisi
                          </Button>
                          <Button
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            onClick={() => {
                              setReviewTarget({
                                program: prog,
                                status: "REJECTED",
                              });
                              setReviewNote(prog.rpkReviewNote ?? "");
                            }}
                          >
                            <XCircle className="mr-1.5 h-4 w-4" />
                            Tolak
                          </Button>
                          {prog.rpkStatus !== "PENDING" && (
                            <Button
                              variant="ghost"
                              onClick={() => handleResetPending(prog)}
                            >
                              <RotateCcw className="mr-1.5 h-4 w-4" />
                              Reset Menunggu
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })()}
            </div>
          ) : (
            /* COMPACT SCANNABLE LIST VIEW (No Wall of Text!) */
            <div className="space-y-5">
              {groupedPrograms.map((group) => (
                <section key={group.category} className="space-y-2">
                  <h3 className="flex items-center gap-2 border-b pb-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                    Kategori {CATEGORY_LABELS[group.category]}
                    <Badge variant="secondary" className="text-[11px]">
                      {group.items.length}
                    </Badge>
                  </h3>

                  <div className="divide-y rounded-lg border bg-card">
                    {group.items.map((prog, idx) => {
                      const slots = getProgramSlots(prog);
                      return (
                        <div
                          key={prog.id}
                          className={cn(
                            "flex flex-col gap-2.5 p-3.5 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between",
                            prog.rpkStatus === "APPROVED" &&
                              "bg-emerald-50/25 dark:bg-emerald-950/10"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => openInPresentation(prog.id)}
                            className="min-w-0 flex-1 text-left space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-muted-foreground">
                                {idx + 1}.
                              </span>
                              <span className="font-semibold text-base text-foreground hover:text-primary">
                                {prog.name}
                              </span>
                              <StatusBadge status={prog.rpkStatus} />
                              {prog.reportingConfigured ? (
                                <Badge
                                  variant="outline"
                                  className="border-teal-300 text-[11px] text-teal-700 dark:text-teal-300"
                                >
                                  {REPORTING_LABELS[prog.reportingMethod]}
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="border-amber-300 text-[11px] text-amber-700"
                                >
                                  Model Laporan Belum Ditetapkan
                                </Badge>
                              )}
                              {prog.requireLiveCamera && (
                                <Camera className="h-3.5 w-3.5 text-teal-600" />
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <span>{formatScheduleDays(prog)}</span>
                              {slots.length > 0 && (
                                <>
                                  <span>•</span>
                                  <span>
                                    {slots.length > 1
                                      ? `${slots.length} shift (${slots.map((s) => s.time).join(", ")})`
                                      : `${slots[0].time} WIB`}
                                  </span>
                                </>
                              )}
                            </div>
                          </button>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs"
                              onClick={() => openInPresentation(prog.id)}
                            >
                              <Presentation className="mr-1 h-3.5 w-3.5" />
                              Bahas
                            </Button>
                            {isAdmin && !period.isRpkRatified && (
                              <Button
                                size="sm"
                                className="h-8 bg-emerald-600 text-xs hover:bg-emerald-700"
                                onClick={() => setApproveTarget(prog)}
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                {prog.rpkStatus === "APPROVED"
                                  ? "Atur Laporan"
                                  : "Tetapkan & Setujui"}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Admin Reporting Config & Approve Dialog */}
      <RpkApproveDialog
        program={approveTarget}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
      />

      {/* Revision / Reject Note Dialog */}
      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open) setReviewTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewTarget?.status === "REVISION_NEEDED"
                ? "Minta Revisi Usulan RPK"
                : "Tolak Usulan RPK"}
            </DialogTitle>
            <DialogDescription>
              {reviewTarget?.program.name} ({reviewTarget?.program.division.name}
              )
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReviewNote} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rpk-review-note">Catatan Rapat *</Label>
              <Textarea
                id="rpk-review-note"
                rows={3}
                placeholder="Jelaskan bagian yang perlu diperbaiki atau alasan penolakan..."
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={
                  reviewTarget?.status === "REJECTED" ? "destructive" : "default"
                }
                disabled={reviewMutation.isPending}
              >
                {reviewMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Simpan Keputusan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Ratify RPK Dialog */}
      <Dialog open={ratifyDialogOpen} onOpenChange={setRatifyDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Pengesahan Rapat Program Kerja (RPK)</DialogTitle>
            <DialogDescription>
              Periode {period.name} • {summary.approvedCount} program kerja
              disetujui di {summary.cabinetsReady}/{summary.totalCabinets}{" "}
              divisi.
            </DialogDescription>
          </DialogHeader>

          {summary.blockers.length > 0 ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Belum Memenuhi Syarat Pengesahan</AlertTitle>
              <AlertDescription>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
                  {summary.blockers.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-emerald-800 dark:text-emerald-300">
                Siap Disahkan
              </AlertTitle>
              <AlertDescription className="text-xs text-emerald-700 dark:text-emerald-300">
                Seluruh divisi sudah memiliki minimal 1 program kerja yang
                disetujui dan tidak ada usulan menggantung.
              </AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleRatify} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rpk-ratify-note">
                Catatan Pengesahan (Opsional)
              </Label>
              <Textarea
                id="rpk-ratify-note"
                rows={2}
                placeholder="Contoh: Disahkan dalam RPK bersama Pengasuh & Ketua Pondok..."
                value={ratifyNote}
                onChange={(e) => setRatifyNote(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRatifyDialogOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700"
                disabled={!summary.canRatify || ratifyMutation.isPending}
              >
                {ratifyMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Sahkan RPK Sekarang
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContent>
  );
}
