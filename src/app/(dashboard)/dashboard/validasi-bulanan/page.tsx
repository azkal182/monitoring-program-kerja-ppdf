"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  CalendarCheck2,
  CheckCircle2,
  SlidersHorizontal,
  PauseCircle,
  RefreshCw,
  Unlock,
  Lock,
  Search,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Info,
  Loader2,
  Clock,
} from "lucide-react";
import type {
  MonthlyOverrideStatus,
  ScheduleType,
} from "@/generated/prisma/enums";
import {
  useManageValidationCycle,
  useMonthlyValidation,
  useSaveMonthlyOverride,
  type MonthlyValidationProgram,
} from "@/hooks/use-monthly-validation";
import { cn } from "@/lib/utils";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { TimeInput24h } from "@/components/shared/time-input-24h";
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

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const CATEGORY_LABELS: Record<ScheduleType, string> = {
  DAILY: "Harian",
  WEEKLY: "Mingguan",
  MONTHLY: "Bulanan",
  INCIDENTAL: "Insidental",
  CUSTOM: "Kustom",
};

const DAYS_OF_WEEK = [
  { value: 1, label: "Sen" },
  { value: 2, label: "Sel" },
  { value: 3, label: "Rab" },
  { value: 4, label: "Kam" },
  { value: 5, label: "Jum" },
  { value: 6, label: "Sab" },
  { value: 0, label: "Min" },
];

function StatusBadge({ status }: { status: MonthlyOverrideStatus }) {
  switch (status) {
    case "CONTINUE":
      return (
        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
          <CheckCircle2 className="mr-1 h-3 w-3" />
          Lanjut (Tervalidasi)
        </Badge>
      );
    case "ADJUSTED":
      return (
        <Badge className="bg-sky-600 hover:bg-sky-600 text-xs">
          <SlidersHorizontal className="mr-1 h-3 w-3" />
          Disesuaikan
        </Badge>
      );
    case "PAUSED":
      return (
        <Badge variant="secondary" className="text-xs">
          <PauseCircle className="mr-1 h-3 w-3" />
          Libur Bulan Ini
        </Badge>
      );
    case "ADDED_INCIDENTAL":
      return (
        <Badge className="bg-violet-600 hover:bg-violet-600 text-xs">
          Insidental Baru
        </Badge>
      );
    case "AUTO_CONTINUED":
    default:
      return (
        <Badge
          variant="outline"
          className="border-emerald-300 text-xs text-emerald-700 dark:text-emerald-300"
        >
          <Clock className="mr-1 h-3 w-3" />
          Auto-Lanjut
        </Badge>
      );
  }
}

export default function ValidasiBulananPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const isCoordinator = session?.user?.role === "KOORDINATOR";
  const userDivisionId = session?.user?.divisionId ?? undefined;

  const [selectedTarget, setSelectedTarget] = useState<{
    year: number;
    month: number;
  } | null>(null);
  const [divisionFilter, setDivisionFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Override modal state
  const [overrideTarget, setOverrideTarget] = useState<{
    program: MonthlyValidationProgram;
    mode: "ADJUSTED" | "PAUSED";
  } | null>(null);
  const [overrideTime, setOverrideTime] = useState("");
  const [overrideDays, setOverrideDays] = useState<number[]>([]);
  const [overrideMonthDaysText, setOverrideMonthDaysText] = useState("");
  const [overrideMetric, setOverrideMetric] = useState("");
  const [overrideNote, setOverrideNote] = useState("");

  // Reopen mid-month modal state
  const [reopenDialogOpen, setReopenDialogOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");

  const { data, isLoading, isError, refetch } = useMonthlyValidation(
    selectedTarget ?? undefined
  );
  const saveOverrideMutation = useSaveMonthlyOverride();
  const cycleMutation = useManageValidationCycle();

  const effectiveYear = data?.year ?? new Date().getFullYear();
  const effectiveMonth = data?.month ?? new Date().getMonth() + 1;

  const filteredPrograms = useMemo(() => {
    const list = data?.programs ?? [];
    return list.filter((p) => {
      if (isCoordinator && !isAdmin && userDivisionId) {
        if (divisionFilter === "OWN" && p.divisionId !== userDivisionId) {
          return false;
        }
      }
      if (
        divisionFilter !== "ALL" &&
        divisionFilter !== "OWN" &&
        p.divisionId !== divisionFilter
      ) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.division.name.toLowerCase().includes(q)
      );
    });
  }, [data?.programs, divisionFilter, searchQuery, isCoordinator, isAdmin, userDivisionId]);

  function shiftMonth(delta: number) {
    let m = effectiveMonth + delta;
    let y = effectiveYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setSelectedTarget({ year: y, month: m });
  }

  function openOverrideModal(
    program: MonthlyValidationProgram,
    mode: "ADJUSTED" | "PAUSED"
  ) {
    setOverrideTarget({ program, mode });
    setOverrideTime(
      program.override?.overrideScheduleTime ?? program.scheduleTime ?? ""
    );
    setOverrideDays(
      program.override?.overrideDays && program.override.overrideDays.length > 0
        ? program.override.overrideDays
        : program.scheduleDays
    );
    setOverrideMonthDaysText(
      program.override?.overrideMonthDays &&
        program.override.overrideMonthDays.length > 0
        ? program.override.overrideMonthDays.join(", ")
        : program.scheduleMonthDays.join(", ")
    );
    setOverrideMetric(
      program.override?.overrideTargetMetric != null
        ? String(program.override.overrideTargetMetric)
        : program.targetMetricValue != null
          ? String(program.targetMetricValue)
          : ""
    );
    setOverrideNote(program.override?.note ?? "");
  }

  async function handleQuickContinue(program: MonthlyValidationProgram) {
    try {
      await saveOverrideMutation.mutateAsync({
        year: effectiveYear,
        month: effectiveMonth,
        programId: program.id,
        status: "CONTINUE",
        note: null,
      });
      toast.success(`"${program.name}" dikonfirmasi lanjut normal`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan status"
      );
    }
  }

  async function handleSaveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!overrideTarget) return;

    const { program, mode } = overrideTarget;
    const parsedMonthDays =
      mode === "ADJUSTED" && program.scheduleType === "MONTHLY"
        ? overrideMonthDaysText
            .split(/[,\s]+/)
            .map((v) => Number(v.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31)
        : [];

    try {
      await saveOverrideMutation.mutateAsync({
        year: effectiveYear,
        month: effectiveMonth,
        programId: program.id,
        status: mode,
        overrideScheduleTime:
          mode === "ADJUSTED" && overrideTime ? overrideTime : null,
        overrideDays:
          mode === "ADJUSTED" &&
          (program.scheduleType === "DAILY" ||
            program.scheduleType === "WEEKLY")
            ? overrideDays
            : [],
        overrideMonthDays: parsedMonthDays,
        overrideTargetMetric:
          mode === "ADJUSTED" &&
          program.reportingMethod === "METRIC" &&
          overrideMetric
            ? Number(overrideMetric)
            : null,
        note: overrideNote.trim(),
      });
      toast.success(
        mode === "PAUSED"
          ? `"${program.name}" ditandai libur untuk ${MONTH_NAMES[effectiveMonth - 1]} ${effectiveYear}`
          : `Penyesuaian "${program.name}" tersimpan`
      );
      setOverrideTarget(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan penyesuaian"
      );
    }
  }

  async function handleReopenMidMonth(e: React.FormEvent) {
    e.preventDefault();
    try {
      await cycleMutation.mutateAsync({
        action: "reopen",
        year: effectiveYear,
        month: effectiveMonth,
        reopenedReason: reopenReason.trim(),
      });
      toast.success(
        `Sesi penyesuaian ${MONTH_NAMES[effectiveMonth - 1]} ${effectiveYear} berhasil dibuka`
      );
      setReopenDialogOpen(false);
      setReopenReason("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membuka penyesuaian"
      );
    }
  }

  async function handleCloseAndSync() {
    try {
      const res = await cycleMutation.mutateAsync({
        action: "close",
        year: effectiveYear,
        month: effectiveMonth,
      });
      const created = res?.syncResult?.created ?? 0;
      const removed = res?.syncResult?.removedPaused ?? 0;
      toast.success(
        `Validasi ditutup & jadwal disinkronkan (${created} jadwal baru, ${removed} jadwal libur dihapus)`
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menutup siklus validasi"
      );
    }
  }

  async function handleSyncSchedules() {
    try {
      const res = await cycleMutation.mutateAsync({
        action: "sync_schedules",
        year: effectiveYear,
        month: effectiveMonth,
      });
      const created = res?.syncResult?.created ?? 0;
      const removed = res?.syncResult?.removedPaused ?? 0;
      toast.success(
        `Sinkronisasi jadwal selesai (${created} jadwal dibuat, ${removed} jadwal libur dihapus)`
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyinkronkan jadwal"
      );
    }
  }

  if (!isAdmin && !isCoordinator) {
    return (
      <PageContent title="Validasi Proker Bulanan">
        <EmptyState
          title="Akses Terbatas"
          description="Halaman ini hanya dapat diakses oleh Admin dan Koordinator divisi."
        />
      </PageContent>
    );
  }

  if (isLoading) {
    return <LoadingState label="Memuat validasi program kerja bulanan..." />;
  }

  if (isError || !data) {
    return (
      <PageContent title="Validasi Proker Bulanan">
        <ErrorState
          title="Gagal memuat validasi bulanan"
          onRetry={() => refetch()}
        />
      </PageContent>
    );
  }

  if (!data.period) {
    return (
      <PageContent
        title="Validasi Proker Bulanan"
        description="Peninjauan validitas program kerja setiap akhir bulan (tgl 25–akhir bulan) atau rapat dadakan awal bulan."
      >
        <EmptyState
          title="Belum ada periode aktif"
          description="Validasi bulanan aktif setelah periode kepengurusan masuk tahap Raker (PLANNING) atau Operasional."
        />
      </PageContent>
    );
  }

  const monthLabel = `${MONTH_NAMES[effectiveMonth - 1]} ${effectiveYear}`;

  return (
    <PageContent
      title="Validasi Proker Bulanan"
      description={`Periode ${data.period.name} • Validasi tgl 25–akhir bulan, auto-lanjut jika tanpa rapat, dan penyesuaian dadakan awal bulan.`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-md border bg-card p-1">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => shiftMonth(-1)}
              title="Bulan sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-32 text-center text-sm font-semibold">
              {monthLabel}
            </span>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => shiftMonth(1)}
              title="Bulan berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {isAdmin && !data.cycle?.evaluationLockedAt && (
            <>
              {!data.windowInfo.canEdit ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReopenDialogOpen(true)}
                >
                  <Unlock className="mr-1.5 h-4 w-4" />
                  Buka Penyesuaian Bulan Ini
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700"
                  disabled={cycleMutation.isPending}
                  onClick={handleCloseAndSync}
                >
                  <Lock className="mr-1.5 h-4 w-4" />
                  Tutup &amp; Sinkronkan Jadwal
                </Button>
              )}

              {data.period.status === "OPERATIONAL" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={cycleMutation.isPending}
                  onClick={handleSyncSchedules}
                >
                  <RefreshCw
                    className={cn(
                      "mr-1.5 h-4 w-4",
                      cycleMutation.isPending && "animate-spin"
                    )}
                  />
                  Sinkronkan Jadwal
                </Button>
              )}
            </>
          )}
        </div>
      }
    >
      {/* Window Status Banner */}
      <Alert
        className={cn(
          data.cycle?.status === "REOPENED_MIDMONTH"
            ? "border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30"
            : data.windowInfo.canEdit
              ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30"
              : "border-sky-300 bg-sky-50/60 dark:border-sky-900 dark:bg-sky-950/30"
        )}
      >
        {data.cycle?.status === "REOPENED_MIDMONTH" ? (
          <AlertTriangle className="h-4 w-4 text-amber-600" />
        ) : (
          <Info className="h-4 w-4 text-primary" />
        )}
        <AlertTitle>
          Status Validasi {monthLabel}:{" "}
          {data.cycle?.status === "REOPENED_MIDMONTH"
            ? "Penyesuaian Dadakan Dibuka"
            : data.windowInfo.canEdit
              ? "Terbuka untuk Validasi"
              : "Berjalan Otomatis (Auto-Carryover)"}
        </AlertTitle>
        <AlertDescription className="text-xs">
          {data.windowInfo.reason}
          {data.cycle?.reopenedReason && (
            <span className="mt-1 block font-medium">
              Alasan buka penyesuaian: &ldquo;{data.cycle.reopenedReason}&rdquo;
            </span>
          )}
        </AlertDescription>
      </Alert>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">Total Proker Sah</CardDescription>
            <CardTitle className="text-2xl">
              {data.summary.totalPrograms}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">
              Lanjut / Auto-Lanjut
            </CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {data.summary.continueCount + data.summary.autoContinuedCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">Disesuaikan</CardDescription>
            <CardTitle className="text-2xl text-sky-600">
              {data.summary.adjustedCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">
              Libur Bulan Ini
            </CardDescription>
            <CardTitle className="text-2xl text-muted-foreground">
              {data.summary.pausedCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters & Program List */}
      <Card>
        <CardHeader className="space-y-3 border-b pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <CalendarCheck2 className="h-5 w-5 text-primary" />
                Daftar Program Kerja — {monthLabel}
              </CardTitle>
              <CardDescription className="text-xs">
                Program yang tidak diubah otomatis berlanjut normal
                (Auto-Lanjut).
              </CardDescription>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Select value={divisionFilter} onValueChange={setDivisionFilter}>
                <SelectTrigger className="h-8 w-full text-xs sm:w-52">
                  <SelectValue placeholder="Filter divisi" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Divisi</SelectItem>
                  {isCoordinator && !isAdmin && (
                    <SelectItem value="OWN">Divisi Saya</SelectItem>
                  )}
                  {data.divisions.map((d) => (
                    <SelectItem key={d.divisionId} value={d.divisionId}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="relative w-full sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari proker / divisi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 pt-4">
          {filteredPrograms.length === 0 ? (
            <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
              Belum ada program kerja disetujui pada filter ini.
            </div>
          ) : (
            filteredPrograms.map((prog) => {
              const canEditRow =
                data.windowInfo.canEdit &&
                (isAdmin || prog.divisionId === userDivisionId);

              return (
                <div
                  key={prog.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-start sm:justify-between",
                    prog.effectiveStatus === "PAUSED" && "bg-muted/40 opacity-80",
                    prog.effectiveStatus === "ADJUSTED" &&
                      "border-sky-300 bg-sky-50/30 dark:border-sky-900 dark:bg-sky-950/20"
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-base">
                        {prog.name}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        {prog.division.name}
                      </Badge>
                      <Badge variant="secondary" className="text-xs">
                        {CATEGORY_LABELS[prog.scheduleType]}
                      </Badge>
                      <StatusBadge status={prog.effectiveStatus} />
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Jam master: {prog.scheduleTime ? `${prog.scheduleTime} WIB` : "Fleksibel"}
                      {prog.override?.overrideScheduleTime && (
                        <span className="font-semibold text-sky-700 dark:text-sky-300">
                          {" "}
                          → Diubah jadi {prog.override.overrideScheduleTime} WIB
                        </span>
                      )}
                      {prog.override?.overrideTargetMetric != null && (
                        <span className="font-semibold text-sky-700 dark:text-sky-300">
                          {" "}
                          • Target: {prog.override.overrideTargetMetric}{" "}
                          {prog.targetMetricUnit}
                        </span>
                      )}
                    </p>

                    {prog.override?.note && (
                      <p className="rounded bg-muted/60 px-2.5 py-1.5 text-xs text-foreground/90">
                        <strong>Catatan:</strong> {prog.override.note}
                      </p>
                    )}
                  </div>

                  {canEditRow && (
                    <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                      <Button
                        size="sm"
                        variant={
                          prog.effectiveStatus === "CONTINUE"
                            ? "default"
                            : "outline"
                        }
                        className="h-8 text-xs"
                        disabled={saveOverrideMutation.isPending}
                        onClick={() => handleQuickContinue(prog)}
                      >
                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                        Lanjut
                      </Button>
                      <Button
                        size="sm"
                        variant={
                          prog.effectiveStatus === "ADJUSTED"
                            ? "default"
                            : "outline"
                        }
                        className="h-8 text-xs"
                        onClick={() => openOverrideModal(prog, "ADJUSTED")}
                      >
                        <SlidersHorizontal className="mr-1 h-3.5 w-3.5" />
                        Sesuaikan
                      </Button>
                      <Button
                        size="sm"
                        variant={
                          prog.effectiveStatus === "PAUSED"
                            ? "secondary"
                            : "outline"
                        }
                        className="h-8 text-xs"
                        onClick={() => openOverrideModal(prog, "PAUSED")}
                      >
                        <PauseCircle className="mr-1 h-3.5 w-3.5" />
                        Libur
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Override Dialog (Adjust / Pause) */}
      <Dialog
        open={Boolean(overrideTarget)}
        onOpenChange={(open) => {
          if (!open) setOverrideTarget(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {overrideTarget?.mode === "PAUSED"
                ? `Tandai Libur — ${monthLabel}`
                : `Sesuaikan Proker — ${monthLabel}`}
            </DialogTitle>
            <DialogDescription>
              {overrideTarget?.program.name} (
              {overrideTarget?.program.division.name})
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveOverride} className="space-y-4">
            {overrideTarget?.mode === "ADJUSTED" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="ov-time" className="text-xs">
                    Ubah Jam Pelaksanaan Khusus Bulan Ini (Format 24 Jam, opsional)
                  </Label>
                  <div>
                    <TimeInput24h
                      id="ov-time"
                      value={overrideTime}
                      onChange={setOverrideTime}
                    />
                  </div>
                </div>

                {(overrideTarget.program.scheduleType === "DAILY" ||
                  overrideTarget.program.scheduleType === "WEEKLY") && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Hari Pelaksanaan Bulan Ini</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {DAYS_OF_WEEK.map((d) => {
                        const active = overrideDays.includes(d.value);
                        return (
                          <Button
                            key={d.value}
                            type="button"
                            size="sm"
                            variant={active ? "default" : "outline"}
                            className="h-7 px-2.5 text-xs"
                            onClick={() =>
                              setOverrideDays((prev) =>
                                prev.includes(d.value)
                                  ? prev.filter((x) => x !== d.value)
                                  : [...prev, d.value]
                              )
                            }
                          >
                            {d.label}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {overrideTarget.program.scheduleType === "MONTHLY" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="ov-mdays" className="text-xs">
                      Tanggal Pelaksanaan Bulan Ini (pisahkan koma)
                    </Label>
                    <Input
                      id="ov-mdays"
                      value={overrideMonthDaysText}
                      onChange={(e) => setOverrideMonthDaysText(e.target.value)}
                      placeholder="1, 15"
                    />
                  </div>
                )}

                {overrideTarget.program.reportingMethod === "METRIC" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="ov-metric" className="text-xs">
                      Target Angka Khusus Bulan Ini (
                      {overrideTarget.program.targetMetricUnit})
                    </Label>
                    <Input
                      id="ov-metric"
                      type="number"
                      step="any"
                      value={overrideMetric}
                      onChange={(e) => setOverrideMetric(e.target.value)}
                    />
                  </div>
                )}
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="ov-note" className="text-xs">
                {overrideTarget?.mode === "PAUSED"
                  ? "Alasan Libur / Tidak Berjalan Bulan Ini *"
                  : "Catatan Penyesuaian *"}
              </Label>
              <Textarea
                id="ov-note"
                rows={3}
                placeholder={
                  overrideTarget?.mode === "PAUSED"
                    ? "Contoh: Diliburkan sementara karena agenda Ujian Akhir Semester..."
                    : "Contoh: Jam dimajukan karena jadwal Ramadhan..."
                }
                value={overrideNote}
                onChange={(e) => setOverrideNote(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOverrideTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saveOverrideMutation.isPending}>
                {saveOverrideMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reopen Mid-Month Dialog */}
      <Dialog open={reopenDialogOpen} onOpenChange={setReopenDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Buka Penyesuaian — {monthLabel}</DialogTitle>
            <DialogDescription>
              Gunakan fitur ini jika ada rapat validasi dadakan di awal bulan.
              Perubahan hanya berlaku maju mulai hari ini dan tidak mengubah
              laporan sebelumnya.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenMidMonth} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reopen-reason">Alasan Buka Penyesuaian *</Label>
              <Textarea
                id="reopen-reason"
                rows={3}
                placeholder="Contoh: Rapat validasi proker baru sempat dilaksanakan pada tanggal 3..."
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={cycleMutation.isPending}>
                {cycleMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Buka Sekarang
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContent>
  );
}
