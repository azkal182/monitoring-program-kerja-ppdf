"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  ClipboardCheck,
  Plus,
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
  Pencil,
  Trash2,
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
} from "lucide-react";
import type {
  ReportingMethod,
  RpkApprovalStatus,
  ScheduleType,
  TimingMode,
} from "@/generated/prisma/enums";
import {
  useDeleteRpkProgram,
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
import { RpkProgramDialog } from "@/components/rpk/rpk-program-dialog";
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

function formatProgramSchedule(p: RpkProgramItem): string {
  const parts: string[] = [];
  if (p.scheduleType === "DAILY" || p.scheduleType === "WEEKLY") {
    if (p.scheduleDays.length === 7) parts.push("Setiap hari");
    else if (p.scheduleDays.length > 0) {
      parts.push(p.scheduleDays.map((d) => DAY_NAMES[d] ?? d).join(", "));
    }
  } else if (p.scheduleType === "MONTHLY" && p.scheduleMonthDays.length > 0) {
    parts.push(`Setiap tanggal ${p.scheduleMonthDays.join(", ")}`);
  } else if (p.scheduleType === "INCIDENTAL") {
    parts.push("Sesuai kebutuhan / agenda");
  }

  if (p.scheduleTime) {
    parts.push(`Pukul ${p.scheduleTime} WIB`);
  }
  return parts.join(" • ") || "Jadwal fleksibel";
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

function StatusBadge({
  status,
  large,
}: {
  status: RpkApprovalStatus;
  large?: boolean;
}) {
  const sizeClass = large ? "px-2.5 py-1 text-xs" : "text-xs";
  switch (status) {
    case "APPROVED":
      return (
        <Badge className={cn("bg-emerald-600 hover:bg-emerald-600", sizeClass)}>
          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
          Disetujui
        </Badge>
      );
    case "REVISION_NEEDED":
      return (
        <Badge
          variant="outline"
          className={cn(
            "border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
            sizeClass
          )}
        >
          <AlertTriangle className="mr-1 h-3.5 w-3.5" />
          Perlu Revisi
        </Badge>
      );
    case "REJECTED":
      return (
        <Badge variant="destructive" className={sizeClass}>
          <XCircle className="mr-1 h-3.5 w-3.5" />
          Ditolak
        </Badge>
      );
    case "PENDING":
    default:
      return (
        <Badge variant="outline" className={sizeClass}>
          <Clock className="mr-1 h-3.5 w-3.5" />
          Menunggu Pembahasan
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

  const [formDialogOpen, setFormDialogOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<RpkProgramItem | null>(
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
  const deleteMutation = useDeleteRpkProgram();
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

    // Sort by category order (DAILY -> WEEKLY -> MONTHLY -> INCIDENTAL) for structured presentation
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

  // Keyboard navigation in Presentation mode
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

  const canSubmitNew = Boolean(
    period &&
      !period.isRpkRatified &&
      (isAdmin ||
        (isCoordinator &&
          !period.isRpkSubmissionLocked &&
          activeCabinet?.divisionId === userDivisionId))
  );

  function selectDivision(divisionId: string) {
    setSelectedDivisionId(divisionId);
    setSlideIndex(0);
  }

  function handlePrevDivision() {
    if (activeCabinetIndex > 0) {
      selectDivision(cabinets[activeCabinetIndex - 1].divisionId);
    }
  }

  function handleNextDivision() {
    if (activeCabinetIndex >= 0 && activeCabinetIndex < cabinets.length - 1) {
      selectDivision(cabinets[activeCabinetIndex + 1].divisionId);
    }
  }

  async function handleQuickApprove(program: RpkProgramItem) {
    try {
      await reviewMutation.mutateAsync({
        id: program.id,
        status: "APPROVED",
        reviewNote: null,
      });
      toast.success(`"${program.name}" disetujui`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyetujui program"
      );
    }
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
        error instanceof Error ? error.message : "Gagal mengubah status program"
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

  async function handleDelete(program: RpkProgramItem) {
    const ok = await confirm({
      title: `Hapus usulan "${program.name}"?`,
      description:
        "Usulan program kerja ini akan dihapus permanen dari draf RPK.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await deleteMutation.mutateAsync(program.id);
      toast.success(`"${program.name}" dihapus`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus program"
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

  function renderProgramCard(
    prog: RpkProgramItem,
    options?: { isSlide?: boolean; numberLabel?: string }
  ) {
    const isSlide = Boolean(options?.isSlide);
    const largeText = isSlide || projectorMode;
    const checklist = Array.isArray(prog.checklistItems)
      ? prog.checklistItems
      : [];

    const canEditThis = Boolean(
      period &&
        !period.isRpkRatified &&
        (isAdmin ||
          (isCoordinator &&
            !period.isRpkSubmissionLocked &&
            prog.divisionId === userDivisionId &&
            (prog.rpkStatus === "PENDING" ||
              prog.rpkStatus === "REVISION_NEEDED")))
    );

    return (
      <article
        key={prog.id}
        className={cn(
          "rounded-xl border bg-card transition-colors",
          isSlide ? "p-5 sm:p-6 space-y-5" : "p-4 sm:p-5 space-y-4",
          prog.rpkStatus === "APPROVED" &&
            "border-emerald-300/80 bg-emerald-50/30 dark:border-emerald-900/60 dark:bg-emerald-950/15",
          prog.rpkStatus === "REVISION_NEEDED" &&
            "border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20",
          prog.rpkStatus === "REJECTED" &&
            "border-destructive/30 bg-destructive/5"
        )}
      >
        {/* Top Row: Title + Category + Status + Edit/Delete */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {options?.numberLabel && (
                <Badge variant="outline" className="font-mono text-xs">
                  {options.numberLabel}
                </Badge>
              )}
              <Badge
                variant="secondary"
                className={cn(largeText ? "px-2.5 py-1 text-xs" : "text-xs")}
              >
                {CATEGORY_LABELS[prog.scheduleType]}
              </Badge>
              <StatusBadge status={prog.rpkStatus} large={largeText} />
              {prog.requireLiveCamera && (
                <Badge
                  variant="outline"
                  className="gap-1 border-teal-400 bg-teal-50 text-xs text-teal-800 dark:bg-teal-950/40 dark:text-teal-300"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Wajib Kamera Langsung
                </Badge>
              )}
            </div>

            <h3
              className={cn(
                "font-bold tracking-tight text-foreground break-words",
                isSlide
                  ? "text-2xl sm:text-3xl leading-snug"
                  : projectorMode
                    ? "text-xl sm:text-2xl leading-snug"
                    : "text-lg leading-snug"
              )}
            >
              {prog.name}
            </h3>
          </div>

          {canEditThis && (
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs"
                onClick={() => {
                  setEditingProgram(prog);
                  setFormDialogOpen(true);
                }}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-destructive hover:text-destructive"
                onClick={() => handleDelete(prog)}
                title="Hapus usulan"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {/* 2x2 Structured Info Grid — High Readability for Presentation */}
        <div className="grid gap-3 md:grid-cols-2">
          {/* 1. Mekanisme Pelaksanaan */}
          <div className="rounded-lg border bg-background p-3.5 sm:p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Mekanisme Pelaksanaan
            </p>
            <p
              className={cn(
                "mt-1.5 whitespace-pre-line leading-relaxed text-foreground",
                largeText ? "text-base" : "text-sm"
              )}
            >
              {prog.mechanism || "-"}
            </p>
          </div>

          {/* 2. Target Capaian */}
          <div className="rounded-lg border bg-background p-3.5 sm:p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Target Capaian
            </p>
            <p
              className={cn(
                "mt-1.5 whitespace-pre-line leading-relaxed text-foreground",
                largeText ? "text-base" : "text-sm"
              )}
            >
              {prog.targetOutcome || "-"}
            </p>
            {prog.reportingMethod === "METRIC" &&
              prog.targetMetricValue != null && (
                <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-sky-50 px-2.5 py-1 text-sm font-semibold text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                  <Target className="h-4 w-4" />
                  Target Terukur: {prog.targetMetricValue}{" "}
                  {prog.targetMetricUnit}
                </div>
              )}
          </div>

          {/* 3. Waktu Pelaksanaan & Mode Keterlambatan */}
          <div className="rounded-lg border bg-background p-3.5 sm:p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <CalendarClock className="h-3.5 w-3.5" />
              Waktu Pelaksanaan
            </p>
            <p
              className={cn(
                "mt-1.5 font-medium text-foreground",
                largeText ? "text-base" : "text-sm"
              )}
            >
              {formatProgramSchedule(prog)}
            </p>
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              <p>
                <span className="font-medium text-foreground/80">
                  Mode Waktu:
                </span>{" "}
                {TIMING_LABELS[prog.timingMode]}
              </p>
              {(prog.timingMode === "SINGLE_CHECKIN" ||
                prog.timingMode === "START_FINISH_AUTO" ||
                prog.timingMode === "DEADLINE_TIME") && (
                <p>
                  <span className="font-medium text-foreground/80">
                    Toleransi Telat:
                  </span>{" "}
                  {prog.graceMinutes} menit
                  {prog.timingMode === "START_FINISH_AUTO" &&
                  prog.sessionDurationMinutes
                    ? ` • Auto-Close: ${prog.sessionDurationMinutes} menit`
                    : ""}
                </p>
              )}
            </div>
          </div>

          {/* 4. Model Pelaporan & Daftar Checklist Lengkap */}
          <div className="rounded-lg border bg-background p-3.5 sm:p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <ReportingIcon method={prog.reportingMethod} className="h-3.5 w-3.5" />
              Model Pelaporan
            </p>
            <p
              className={cn(
                "mt-1.5 font-medium text-foreground",
                largeText ? "text-base" : "text-sm"
              )}
            >
              {REPORTING_LABELS[prog.reportingMethod]}
            </p>

            {prog.reportingMethod === "CHECKLIST" && checklist.length > 0 && (
              <div className="mt-2.5 space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">
                  Poin Checklist ({checklist.length}):
                </p>
                <ul className="space-y-1">
                  {checklist.map((item, idx) => (
                    <li
                      key={idx}
                      className={cn(
                        "flex items-start gap-2 text-foreground/90",
                        largeText ? "text-sm" : "text-xs"
                      )}
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {prog.reportingMethod === "DOCUMENTATION" && (
              <p className="mt-2 text-xs text-muted-foreground">
                Bukti utama:{" "}
                <span className="font-medium text-foreground/80">
                  {prog.requirementType === "PHOTO"
                    ? "Foto Dokumentasi"
                    : "Dokumen / PDF"}
                </span>{" "}
                (minimal {prog.minUploads} lampiran)
              </p>
            )}
          </div>
        </div>

        {/* Catatan Tambahan */}
        {prog.description && (
          <div className="rounded-lg border border-dashed bg-muted/20 px-4 py-2.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <MessageSquareText className="h-3.5 w-3.5" />
              Catatan Tambahan
            </p>
            <p
              className={cn(
                "mt-1 whitespace-pre-line text-foreground/90",
                largeText ? "text-sm" : "text-xs"
              )}
            >
              {prog.description}
            </p>
          </div>
        )}

        {/* Catatan Review RPK */}
        {prog.rpkReviewNote && (
          <div className="rounded-lg border border-amber-300 bg-amber-50/80 px-4 py-2.5 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="text-xs font-semibold uppercase tracking-wide">
              Catatan Keputusan RPK
            </p>
            <p className={cn("mt-1", largeText ? "text-sm" : "text-xs")}>
              {prog.rpkReviewNote}
            </p>
          </div>
        )}

        {/* Footer: Submitter & Admin Decision Controls */}
        <div className="flex flex-col gap-3 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {prog.rpkSubmittedBy
              ? `Disetorkan oleh ${prog.rpkSubmittedBy.name}`
              : "Program kerja terdaftar"}
            {prog.rpkDecidedBy && prog.rpkDecidedAt
              ? ` • Diputuskan oleh ${prog.rpkDecidedBy.name} (${formatInJakarta(prog.rpkDecidedAt, "dd MMM HH:mm")} WIB)`
              : ""}
          </p>

          {isAdmin && period && !period.isRpkRatified && (
            <div className="flex flex-wrap items-center gap-2">
              {prog.rpkStatus !== "APPROVED" && (
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700"
                  disabled={reviewMutation.isPending}
                  onClick={() => handleQuickApprove(prog)}
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  Setujui
                </Button>
              )}
              {prog.rpkStatus !== "REVISION_NEEDED" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="border-amber-300 text-amber-700 hover:text-amber-800 dark:text-amber-300"
                  disabled={reviewMutation.isPending}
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
              )}
              {prog.rpkStatus !== "REJECTED" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={reviewMutation.isPending}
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
              )}
              {prog.rpkStatus !== "PENDING" && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={reviewMutation.isPending}
                  onClick={() => handleResetPending(prog)}
                >
                  <RotateCcw className="mr-1.5 h-4 w-4" />
                  Reset
                </Button>
              )}
            </div>
          )}
        </div>
      </article>
    );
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
      <PageContent
        title="Rapat Program Kerja (RPK)"
        description="Penyusunan, pembahasan, dan pengesahan program kerja tiap divisi."
      >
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
          : "Setoran draf proker (Harian, Mingguan, Bulanan, Insidental), presentasi pembahasan, hingga pengesahan RPK."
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

          {!projectorMode && data.periods.length > 1 && (
            <Select
              value={period.id}
              onValueChange={(val) => {
                setSelectedPeriodId(val);
                setSelectedDivisionId(null);
                setSlideIndex(0);
              }}
            >
              <SelectTrigger className="h-8 w-48 text-xs">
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

          {/* View Mode Toggle: Daftar vs Presentasi Slide */}
          <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "list" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setViewMode("list")}
            >
              <LayoutList className="mr-1.5 h-3.5 w-3.5" />
              Daftar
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
      {/* Compact Summary Bar in Projector/Presentation Mode, or KPI Cards in Normal Mode */}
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

          {/* Division Quick Switcher Bar for Full-Width Presentation */}
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              disabled={activeCabinetIndex <= 0}
              onClick={handlePrevDivision}
              title="Divisi sebelumnya"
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
                    {idx + 1}. {c.name} ({c.approved} sah / {c.total} total)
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
              onClick={handleNextDivision}
              title="Divisi berikutnya"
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

      {/* Main Content Layout: Full-Width in Presentation/Projector, or Clean 3+9 Grid in Normal List */}
      <div
        className={cn(
          "grid gap-4",
          fullWidthMode ? "grid-cols-1" : "lg:grid-cols-12"
        )}
      >
        {/* Left Sidebar (only in normal non-projector list mode) */}
        {!fullWidthMode && (
          <Card className="flex flex-col lg:col-span-3 lg:max-h-[calc(100vh-260px)] lg:sticky lg:top-4">
            <CardHeader className="shrink-0 space-y-2.5 pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4 text-primary" />
                Daftar Divisi ({cabinets.length})
              </CardTitle>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari divisi / ketua..."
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
                          className="shrink-0 border-amber-300 text-[10px] text-amber-700 dark:text-amber-300"
                        >
                          Belum Sah
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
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

        {/* Right / Main Presentation Area */}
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

                {canSubmitNew && activeCabinet && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingProgram(null);
                      setFormDialogOpen(true);
                    }}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Setor Draf RPK
                  </Button>
                )}
              </div>

              {/* Filter Bar */}
              <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "ALL", label: "Semua Kategori" },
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
                  <div className="relative flex-1 sm:w-48">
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

          {/* Program Content: Presentation Slide View vs Grouped List View */}
          {filteredPrograms.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center text-sm text-muted-foreground">
                <p>Belum ada program kerja RPK pada filter ini.</p>
                {canSubmitNew && activeCabinet && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingProgram(null);
                      setFormDialogOpen(true);
                    }}
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    Tambah Draf Pertama
                  </Button>
                )}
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
                    (Gunakan panah ← / → di keyboard)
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

              {/* Active Slide Card */}
              {renderProgramCard(currentSlideProgram, {
                isSlide: true,
                numberLabel: `#${safeSlideIndex + 1}`,
              })}
            </div>
          ) : (
            <div className="space-y-6">
              {groupedPrograms.map((group) => (
                <section key={group.category} className="space-y-3">
                  <div className="flex items-center justify-between border-b pb-1.5">
                    <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-primary">
                      Kategori {CATEGORY_LABELS[group.category]}
                      <Badge variant="secondary" className="text-xs">
                        {group.items.length} Program
                      </Badge>
                    </h3>
                  </div>
                  <div className="space-y-4">
                    {group.items.map((prog, idx) =>
                      renderProgramCard(prog, {
                        numberLabel: `${idx + 1}`,
                      })
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Form Dialog */}
      <RpkProgramDialog
        open={formDialogOpen}
        onOpenChange={setFormDialogOpen}
        periodId={period.id}
        cabinets={cabinets}
        isAdmin={isAdmin}
        defaultDivisionId={activeCabinet?.divisionId}
        editingProgram={editingProgram}
      />

      {/* Review Note Dialog (Revision / Reject) */}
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
                placeholder={
                  reviewTarget?.status === "REVISION_NEEDED"
                    ? "Jelaskan bagian yang perlu diperbaiki (misal target kurang terukur atau ganti metode laporan)..."
                    : "Alasan penolakan usulan program kerja..."
                }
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
                  reviewTarget?.status === "REJECTED"
                    ? "destructive"
                    : "default"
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
