"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Unlock,
  ShieldCheck,
  ShieldAlert,
  Clock,
  AlertTriangle,
  ExternalLink,
  Search,
  BarChart3,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import {
  useLockMonthlyEvaluation,
  useMonthlyEvaluation,
  useVerifySession,
  type EvaluationSessionItem,
} from "@/hooks/use-evaluation";
import { formatInJakarta } from "@/lib/timezone";
import { cn } from "@/lib/utils";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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

type SpotCheckFilter = "all" | "late" | "issues" | "unverified" | "invalid";

export default function EvaluasiBulananPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const isCoordinator = session?.user?.role === "KOORDINATOR";

  const [selectedTarget, setSelectedTarget] = useState<{
    year: number;
    month: number;
  } | null>(null);
  const [spotFilter, setSpotFilter] = useState<SpotCheckFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [invalidTarget, setInvalidTarget] =
    useState<EvaluationSessionItem | null>(null);
  const [invalidNote, setInvalidNote] = useState("");

  const { data, isLoading, isError, refetch } = useMonthlyEvaluation(
    selectedTarget ?? undefined
  );
  const lockMutation = useLockMonthlyEvaluation();
  const verifyMutation = useVerifySession();

  const effectiveYear = data?.year ?? new Date().getFullYear();
  const effectiveMonth = data?.month ?? new Date().getMonth() + 1;

  const filteredSessions = useMemo(() => {
    const list = data?.sessions ?? [];
    return list.filter((s) => {
      if (spotFilter === "late" && s.timelinessStatus !== "LATE") return false;
      if (
        spotFilter === "issues" &&
        !s.issueNote &&
        s.status !== "COMPLETED_WITH_ISSUE" &&
        s.status !== "PARTIAL"
      ) {
        return false;
      }
      if (
        spotFilter === "unverified" &&
        s.verificationStatus !== "UNVERIFIED"
      ) {
        return false;
      }
      if (spotFilter === "invalid" && s.verificationStatus !== "INVALID") {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        s.programName.toLowerCase().includes(q) ||
        s.divisionName.toLowerCase().includes(q) ||
        s.reporterName.toLowerCase().includes(q)
      );
    });
  }, [data?.sessions, spotFilter, searchQuery]);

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

  async function handleToggleLock() {
    if (!data) return;
    const nextLock = !Boolean(data.evaluationLockedAt);
    try {
      await lockMutation.mutateAsync({
        year: effectiveYear,
        month: effectiveMonth,
        lock: nextLock,
      });
      toast.success(
        nextLock
          ? "Evaluasi bulan ini resmi ditutup/dikunci"
          : "Kunci evaluasi bulan ini dibuka kembali"
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengubah tutup buku"
      );
    }
  }

  async function handleMarkVerified(item: EvaluationSessionItem) {
    try {
      await verifyMutation.mutateAsync({
        sessionId: item.sessionId,
        verificationStatus: "VERIFIED",
        verificationNote: null,
      });
      toast.success(`Laporan "${item.programName}" ditandai Terverifikasi`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memverifikasi laporan"
      );
    }
  }

  async function handleConfirmInvalid(e: React.FormEvent) {
    e.preventDefault();
    if (!invalidTarget) return;
    try {
      await verifyMutation.mutateAsync({
        sessionId: invalidTarget.sessionId,
        verificationStatus: "INVALID",
        verificationNote: invalidNote.trim(),
      });
      toast.success(
        `Laporan "${invalidTarget.programName}" ditandai Tidak Valid`
      );
      setInvalidTarget(null);
      setInvalidNote("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menandai tidak valid"
      );
    }
  }

  if (!isAdmin && !isCoordinator) {
    return (
      <PageContent title="Evaluasi Bulanan">
        <EmptyState
          title="Akses Terbatas"
          description="Halaman Evaluasi Bulanan hanya dapat diakses oleh Admin dan Koordinator."
        />
      </PageContent>
    );
  }

  if (isLoading) {
    return <LoadingState label="Menghitung data evaluasi bulanan..." />;
  }

  if (isError || !data) {
    return (
      <PageContent title="Evaluasi Bulanan">
        <ErrorState
          title="Gagal memuat data evaluasi"
          onRetry={() => refetch()}
        />
      </PageContent>
    );
  }

  if (!data.period) {
    return (
      <PageContent title="Evaluasi Bulanan">
        <EmptyState
          title="Belum ada periode kepengurusan"
          description="Data evaluasi akan tersedia setelah periode berjalan."
        />
      </PageContent>
    );
  }

  const monthLabel = `${MONTH_NAMES[effectiveMonth - 1]} ${effectiveYear}`;
  const isLocked = Boolean(data.evaluationLockedAt);

  return (
    <PageContent
      title="Evaluasi Bulanan Program Kerja"
      description={`Periode ${data.period.name} • Standar 4 pilar evaluasi bersama lintas divisi & spot-check laporan.`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-md border bg-card p-1">
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => shiftMonth(-1)}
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
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              window.location.href = `/api/evaluation/export?year=${effectiveYear}&month=${effectiveMonth}`;
            }}
          >
            <Download className="mr-1.5 h-4 w-4" />
            Export PDF
          </Button>

          {isAdmin && (
            <Button
              size="sm"
              variant={isLocked ? "outline" : "default"}
              className={!isLocked ? "bg-emerald-600 hover:bg-emerald-700" : ""}
              disabled={lockMutation.isPending}
              onClick={handleToggleLock}
            >
              {isLocked ? (
                <>
                  <Unlock className="mr-1.5 h-4 w-4" />
                  Buka Kunci Bulan
                </>
              ) : (
                <>
                  <Lock className="mr-1.5 h-4 w-4" />
                  Tutup Buku Evaluasi
                </>
              )}
            </Button>
          )}
        </div>
      }
    >
      {isLocked && (
        <Alert className="border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30">
          <Lock className="h-4 w-4 text-emerald-600" />
          <AlertTitle className="text-emerald-800 dark:text-emerald-300">
            Evaluasi {monthLabel} Sudah Tutup Buku (Final)
          </AlertTitle>
          <AlertDescription className="text-xs text-emerald-700 dark:text-emerald-300">
            Dikunci oleh {data.evaluationLockedBy?.name ?? "Admin"}
            {data.evaluationLockedAt
              ? ` pada ${formatInJakarta(data.evaluationLockedAt, "dd MMM yyyy HH:mm")} WIB`
              : ""}
            . Laporan susulan untuk bulan ini tidak dapat ditambahkan lagi.
          </AlertDescription>
        </Alert>
      )}

      {/* 4-Pillar Overall KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">
              1. Keterlaksanaan
            </CardDescription>
            <CardTitle className="text-2xl text-emerald-600">
              {data.overall.executionRate}%
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 pb-4 text-xs text-muted-foreground">
            <Progress value={data.overall.executionRate} className="h-1.5" />
            <p>
              {data.overall.executedValid} dari {data.overall.totalSchedules}{" "}
              jadwal valid
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">
              2. Ketepatan Waktu
            </CardDescription>
            <CardTitle className="text-2xl text-sky-600">
              {data.overall.punctualityRate}%
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 pb-4 text-xs text-muted-foreground">
            <Progress value={data.overall.punctualityRate} className="h-1.5" />
            <p>
              {data.overall.lateCount}x telat • rata-rata{" "}
              {data.overall.avgLateMinutes} menit
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">
              3. Capaian Target
            </CardDescription>
            <CardTitle className="text-2xl text-violet-600">
              {data.overall.targetAchievementRate}%
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 pb-4 text-xs text-muted-foreground">
            <Progress
              value={data.overall.targetAchievementRate}
              className="h-1.5"
            />
            <p>Standar gabungan 4 metode laporan</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardDescription className="text-xs">
              4. Kendala / Tidak Valid
            </CardDescription>
            <CardTitle className="text-2xl text-amber-600">
              {data.overall.issueCount} / {data.overall.invalidCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-4 text-xs text-muted-foreground">
            <p>{data.overall.verifiedCount} laporan terverifikasi Admin</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs: Division Comparison vs Spot-Check & Issues */}
      <Tabs defaultValue="divisions" className="space-y-4">
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
          <TabsTrigger value="divisions" className="gap-1.5 text-xs sm:text-sm">
            <BarChart3 className="h-4 w-4" />
            Rekap per Divisi ({data.divisions.length})
          </TabsTrigger>
          <TabsTrigger value="spotcheck" className="gap-1.5 text-xs sm:text-sm">
            <ShieldCheck className="h-4 w-4" />
            Spot-Check &amp; Kendala ({data.sessions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="divisions">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">
                Perbandingan Evaluasi Antar Divisi — {monthLabel}
              </CardTitle>
              <CardDescription className="text-xs">
                Acuan objektif rapat evaluasi bulanan bersama.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.divisions.length === 0 ? (
                <EmptyState
                  title="Belum ada data divisi"
                  description="Belum ada jadwal atau laporan pada bulan ini."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10 text-center">No</TableHead>
                        <TableHead>Divisi / Kabinet</TableHead>
                        <TableHead className="text-center">Jadwal</TableHead>
                        <TableHead className="text-center">
                          Keterlaksanaan
                        </TableHead>
                        <TableHead className="text-center">
                          Tepat Waktu
                        </TableHead>
                        <TableHead className="text-center">
                          Capaian Target
                        </TableHead>
                        <TableHead className="text-center">
                          Telat (Rata²)
                        </TableHead>
                        <TableHead className="text-center">
                          Invalid / Kendala
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.divisions.map((div, idx) => (
                        <TableRow key={div.divisionId}>
                          <TableCell className="text-center text-muted-foreground tabular-nums">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-medium">
                            {div.divisionName}
                          </TableCell>
                          <TableCell className="text-center tabular-nums">
                            {div.executedValid}/{div.totalSchedules}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant={
                                div.executionRate >= 80
                                  ? "default"
                                  : div.executionRate >= 50
                                    ? "secondary"
                                    : "destructive"
                              }
                              className={
                                div.executionRate >= 80
                                  ? "bg-emerald-600 hover:bg-emerald-600"
                                  : ""
                              }
                            >
                              {div.executionRate}%
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center tabular-nums">
                            {div.punctualityRate}%
                          </TableCell>
                          <TableCell className="text-center tabular-nums font-medium">
                            {div.targetAchievementRate}%
                          </TableCell>
                          <TableCell className="text-center text-xs tabular-nums">
                            {div.lateCount > 0 ? (
                              <span className="text-destructive font-medium">
                                {div.lateCount}x ({div.avgLateMinutes}m)
                              </span>
                            ) : (
                              <span className="text-muted-foreground">0x</span>
                            )}
                          </TableCell>
                          <TableCell className="text-center text-xs tabular-nums">
                            <span
                              className={
                                div.invalidCount > 0
                                  ? "font-semibold text-destructive"
                                  : "text-muted-foreground"
                              }
                            >
                              {div.invalidCount}
                            </span>{" "}
                            /{" "}
                            <span
                              className={
                                div.issueCount > 0
                                  ? "font-semibold text-amber-600"
                                  : "text-muted-foreground"
                              }
                            >
                              {div.issueCount}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="spotcheck">
          <Card>
            <CardHeader className="space-y-3 border-b pb-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-lg">
                    Spot-Check &amp; Daftar Kendala — {monthLabel}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Admin dapat memverifikasi laporan atau menandai Tidak Valid
                    (otomatis memotong skor keterlaksanaan).
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-60">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Cari program / divisi / pelapor..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "all", label: "Semua" },
                    { key: "late", label: "Terlambat" },
                    { key: "issues", label: "Ada Kendala" },
                    { key: "unverified", label: "Belum Verifikasi" },
                    { key: "invalid", label: "Tidak Valid" },
                  ] as const
                ).map((f) => (
                  <Button
                    key={f.key}
                    size="sm"
                    variant={spotFilter === f.key ? "default" : "outline"}
                    className="h-7 px-2.5 text-xs"
                    onClick={() => setSpotFilter(f.key)}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="space-y-3 pt-4">
              {filteredSessions.length === 0 ? (
                <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
                  Tidak ada laporan pada filter ini.
                </div>
              ) : (
                filteredSessions.map((item) => (
                  <div
                    key={item.sessionId}
                    className={cn(
                      "space-y-2 rounded-lg border p-4",
                      item.verificationStatus === "INVALID" &&
                        "border-destructive/40 bg-destructive/5",
                      item.verificationStatus === "VERIFIED" &&
                        "border-emerald-300/60 bg-emerald-50/20 dark:border-emerald-900/50"
                    )}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">
                            {item.programName}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {item.divisionName}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            Skor Target: {item.targetScore}%
                          </Badge>
                          {item.timelinessStatus === "LATE" && (
                            <Badge variant="destructive" className="text-xs">
                              <Clock className="mr-1 h-3 w-3" />
                              {item.lateDays > 0
                                ? `Telat ${item.lateDays} hari`
                                : `Telat ${item.lateMinutes} mnt`}
                            </Badge>
                          )}
                          {item.isAutoClosed && (
                            <Badge variant="outline" className="text-xs">
                              Auto-Close
                            </Badge>
                          )}
                          {item.verificationStatus === "VERIFIED" && (
                            <Badge className="bg-teal-600 hover:bg-teal-600 text-xs">
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Terverifikasi
                            </Badge>
                          )}
                          {item.verificationStatus === "INVALID" && (
                            <Badge variant="destructive" className="text-xs">
                              <ShieldAlert className="mr-1 h-3 w-3" />
                              Tidak Valid
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {formatInJakarta(item.scheduleDate, "dd MMM yyyy")} •
                          Pelapor: {item.reporterName} • Foto: {item.photosCount} •
                          Dokumen: {item.documentsCount}
                        </p>
                      </div>

                      <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                        <Button asChild size="sm" variant="ghost" className="h-7 px-2 text-xs">
                          <Link href={`/field/session/${item.sessionId}`}>
                            <ExternalLink className="mr-1 h-3.5 w-3.5" />
                            Detail
                          </Link>
                        </Button>
                        {isAdmin && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 border-emerald-300 px-2 text-xs text-emerald-700"
                              disabled={verifyMutation.isPending}
                              onClick={() => handleMarkVerified(item)}
                            >
                              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                              Valid
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                              disabled={verifyMutation.isPending}
                              onClick={() => {
                                setInvalidTarget(item);
                                setInvalidNote(item.verificationNote ?? "");
                              }}
                            >
                              <ShieldAlert className="mr-1 h-3.5 w-3.5" />
                              Tidak Valid
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {item.issueNote && (
                      <p className="rounded bg-amber-50/80 px-3 py-1.5 text-xs text-amber-950 dark:bg-amber-950/30 dark:text-amber-200">
                        <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />
                        <strong>Kendala:</strong> {item.issueNote}
                        {item.followUpNote && (
                          <span className="block mt-0.5">
                            <strong>Tindak Lanjut:</strong> {item.followUpNote}
                          </span>
                        )}
                      </p>
                    )}

                    {item.verificationStatus === "INVALID" &&
                      item.verificationNote && (
                        <p className="rounded bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
                          <strong>Catatan Penolakan Admin:</strong>{" "}
                          {item.verificationNote}
                        </p>
                      )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Mark Invalid Dialog */}
      <Dialog
        open={Boolean(invalidTarget)}
        onOpenChange={(open) => {
          if (!open) setInvalidTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tandai Laporan Tidak Valid</DialogTitle>
            <DialogDescription>
              {invalidTarget?.programName} ({invalidTarget?.divisionName})
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmInvalid} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="invalid-note">Alasan Penolakan *</Label>
              <Textarea
                id="invalid-note"
                rows={3}
                placeholder="Contoh: Foto tidak sesuai lokasi/waktu kegiatan atau laporan tidak lengkap..."
                value={invalidNote}
                onChange={(e) => setInvalidNote(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setInvalidTarget(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={verifyMutation.isPending}
              >
                {verifyMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Tandai Tidak Valid
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContent>
  );
}
