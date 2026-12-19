"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Clock,
  Camera,
  FileText,
  CheckCircle,
  AlertCircle,
  XCircle,
  Play,
  ChevronRight,
  CalendarDays,
  Lock,
} from "lucide-react";

import {
  useTodaySchedules,
  useStartSession,
  type ScheduleWithSession,
} from "@/hooks/use-sessions";
import { formatDate, getJakartaDayName } from "@/lib/utils";
import { formatInJakarta } from "@/lib/timezone";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Spinner } from "@/components/ui/spinner";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";

type StatusKind =
  | "pending"
  | "draft"
  | "completed"
  | "issue"
  | "failed"
  | "locked"
  | "unknown";

type StatusInfo = {
  status: StatusKind;
  label: string;
  icon: typeof Clock;
  iconBg: string;
  stripeColor: string;
  badgeClass?: string;
  sessionId?: string;
  ownerName?: string;
};

function getStartWindowHint(scheduleTime: string | null): {
  isBeforeWindow: boolean;
  earliestLabel: string | null;
} {
  if (!scheduleTime) return { isBeforeWindow: false, earliestLabel: null };
  const [hoursStr, minsStr] = scheduleTime.split(":");
  const hours = Number(hoursStr);
  const mins = Number(minsStr);
  if (Number.isNaN(hours) || Number.isNaN(mins)) {
    return { isBeforeWindow: false, earliestLabel: null };
  }

  const nowStr = formatInJakarta(new Date(), "HH:mm");
  const [nowH, nowM] = nowStr.split(":").map(Number);
  const nowMinutes = nowH * 60 + nowM;
  const scheduleMinutes = hours * 60 + mins;
  const earliestMinutes = scheduleMinutes - 30;

  if (nowMinutes < earliestMinutes) {
    const safeMinutes = ((earliestMinutes % 1440) + 1440) % 1440;
    const h = String(Math.floor(safeMinutes / 60)).padStart(2, "0");
    const m = String(safeMinutes % 60).padStart(2, "0");
    return { isBeforeWindow: true, earliestLabel: `${h}:${m}` };
  }

  return { isBeforeWindow: false, earliestLabel: null };
}

function getStatusInfo(
  schedule: ScheduleWithSession,
  userId?: string
): StatusInfo {
  const existingSession = schedule.sessions[0];

  if (!existingSession) {
    return {
      status: "pending",
      label: "Belum dimulai",
      icon: Play,
      iconBg: "bg-muted text-muted-foreground",
      stripeColor: "bg-muted-foreground/30",
    };
  }

  const isOwner = existingSession.userId === userId;
  let baseStatus: StatusInfo;

  switch (existingSession.status) {
    case "DRAFT":
      baseStatus = {
        status: "draft",
        label: "Sedang berjalan",
        icon: Clock,
        iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        stripeColor: "bg-amber-500",
        badgeClass:
          "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
        sessionId: existingSession.id,
      };
      break;
    case "COMPLETED":
      baseStatus = {
        status: "completed",
        label: "Selesai",
        icon: CheckCircle,
        iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        stripeColor: "bg-emerald-500",
        badgeClass:
          "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
        sessionId: existingSession.id,
      };
      break;
    case "COMPLETED_WITH_ISSUE":
      baseStatus = {
        status: "issue",
        label: "Terlaksana (Kendala)",
        icon: AlertCircle,
        iconBg: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
        stripeColor: "bg-orange-500",
        badgeClass:
          "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300",
        sessionId: existingSession.id,
      };
      break;
    case "NOT_EXECUTED":
      baseStatus = {
        status: "failed",
        label: "Tidak terlaksana",
        icon: XCircle,
        iconBg: "bg-destructive/15 text-destructive",
        stripeColor: "bg-destructive",
        badgeClass:
          "border-destructive/40 bg-destructive/10 text-destructive",
        sessionId: existingSession.id,
      };
      break;
    default:
      baseStatus = {
        status: "unknown",
        label: "Unknown",
        icon: Clock,
        iconBg: "bg-muted text-muted-foreground",
        stripeColor: "bg-muted",
      };
      break;
  }

  if (isOwner) {
    return baseStatus;
  }

  return {
    ...baseStatus,
    status: "locked",
    icon: Lock,
    sessionId: undefined,
    ownerName: existingSession.user?.name,
  };
}

const PRIORITY: Record<StatusKind, number> = {
  draft: 0,
  pending: 1,
  failed: 2,
  issue: 3,
  completed: 4,
  locked: 5,
  unknown: 6,
};

export default function FieldTodayPage() {
  const router = useRouter();
  const { data: authSession } = useSession();
  const { data: schedules, isLoading, isError, refetch } = useTodaySchedules();
  const startMutation = useStartSession();
  const [startingId, setStartingId] = useState<string | null>(null);
  const [tab, setTab] = useState<"all" | "action" | "done">("all");

  async function handleStart(scheduleId: string) {
    setStartingId(scheduleId);
    try {
      const session = await startMutation.mutateAsync(scheduleId);
      toast.success("Sesi dimulai!");
      router.push(`/field/session/${session.id}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memulai sesi"
      );
      setStartingId(null);
    }
  }

  function handleContinue(sessionId: string) {
    router.push(`/field/session/${sessionId}`);
  }

  const enriched = useMemo(() => {
    const list = schedules ?? [];
    return list
      .map((schedule) => ({
        schedule,
        info: getStatusInfo(schedule, authSession?.user?.id),
      }))
      .sort((a, b) => PRIORITY[a.info.status] - PRIORITY[b.info.status]);
  }, [schedules, authSession?.user?.id]);

  const counts = useMemo(() => {
    const total = enriched.length;
    const action = enriched.filter(
      (item) => item.info.status === "pending" || item.info.status === "draft"
    ).length;
    const done = enriched.filter(
      (item) =>
        item.info.status === "completed" || item.info.status === "issue"
    ).length;
    return {
      total,
      action,
      done,
      otherDone: total - action,
      progressPercent: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [enriched]);

  const visibleItems = useMemo(() => {
    if (tab === "action") {
      return enriched.filter(
        (item) => item.info.status === "pending" || item.info.status === "draft"
      );
    }
    if (tab === "done") {
      return enriched.filter(
        (item) =>
          item.info.status !== "pending" && item.info.status !== "draft"
      );
    }
    return enriched;
  }, [enriched, tab]);

  const today = new Date();

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-muted-foreground">
                {getJakartaDayName(today)}
              </p>
              <p className="text-base font-semibold truncate">
                {formatDate(today)}
              </p>
            </div>
            {counts.total > 0 && (
              <Badge variant="outline" className="tabular-nums shrink-0">
                {counts.done}/{counts.total} selesai
              </Badge>
            )}
          </div>

          {counts.total > 0 && (
            <div className="space-y-1.5">
              <Progress value={counts.progressPercent} className="h-2" />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Progres pelaporan hari ini</span>
                <span className="font-medium text-foreground tabular-nums">
                  {counts.progressPercent}%
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {isLoading ? (
        <LoadingState label="Memuat jadwal hari ini..." />
      ) : isError ? (
        <ErrorState
          title="Gagal memuat jadwal"
          description="Periksa koneksi internet Anda lalu coba muat ulang."
          onRetry={() => refetch()}
        />
      ) : enriched.length === 0 ? (
        <EmptyState
          icon={CheckCircle}
          title="Tidak ada jadwal hari ini"
          description="Semua program kerja untuk departemen Anda pada hari ini belum ada yang dijadwalkan."
        />
      ) : (
        <>
          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as "all" | "action" | "done")}
          >
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="all">Semua ({counts.total})</TabsTrigger>
              <TabsTrigger value="action">
                Perlu Aksi ({counts.action})
              </TabsTrigger>
              <TabsTrigger value="done">
                Selesai ({counts.otherDone})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {visibleItems.length === 0 ? (
            <EmptyState
              icon={CheckCircle}
              title={
                tab === "action"
                  ? "Semua jadwal sudah ditangani"
                  : "Belum ada laporan selesai"
              }
              description={
                tab === "action"
                  ? "Tidak ada jadwal yang menunggu untuk dikerjakan saat ini."
                  : "Jadwal yang sudah dilaporkan akan tampil di tab ini."
              }
            />
          ) : (
            <div className="space-y-3">
              {visibleItems.map(({ schedule, info }) => {
                const StatusIcon = info.icon;
                const windowHint =
                  info.status === "pending"
                    ? getStartWindowHint(schedule.program.scheduleTime)
                    : { isBeforeWindow: false, earliestLabel: null };
                const isThisStarting = startingId === schedule.id;

                return (
                  <Card key={schedule.id} className="overflow-hidden">
                    <CardContent className="p-0">
                      <div className="flex items-stretch">
                        <div className={`w-1.5 shrink-0 ${info.stripeColor}`} />

                        <div className="flex flex-1 flex-col gap-3 p-4">
                          <div className="flex items-start gap-3">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${info.iconBg}`}
                            >
                              <StatusIcon className="h-5 w-5" />
                            </div>

                            <div className="flex-1 min-w-0 space-y-1.5">
                              <h3 className="font-semibold leading-snug break-words">
                                {schedule.program.name}
                              </h3>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1 tabular-nums">
                                  <Clock className="h-3.5 w-3.5 shrink-0" />
                                  {schedule.program.scheduleTime || "--:--"}
                                </span>
                                <span className="flex items-center gap-1">
                                  {schedule.program.requirementType === "PHOTO" ? (
                                    <Camera className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5 shrink-0" />
                                  )}
                                  Min. {schedule.program.minUploads}{" "}
                                  {schedule.program.requirementType === "PHOTO"
                                    ? "foto"
                                    : "dokumen"}
                                </span>
                                {info.ownerName && (
                                  <span>• Petugas: {info.ownerName}</span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <Badge
                                  variant="outline"
                                  className={`text-xs ${info.badgeClass ?? ""}`}
                                >
                                  {info.label}
                                </Badge>
                                {windowHint.isBeforeWindow &&
                                  windowHint.earliestLabel && (
                                    <Badge
                                      variant="secondary"
                                      className="text-xs font-normal"
                                    >
                                      Buka pkl {windowHint.earliestLabel} WIB
                                    </Badge>
                                  )}
                              </div>
                            </div>
                          </div>

                          {info.status === "pending" && (
                            <Button
                              size="lg"
                              onClick={() => handleStart(schedule.id)}
                              disabled={startMutation.isPending}
                              className="w-full h-11 font-medium"
                            >
                              {isThisStarting ? (
                                <>
                                  <Spinner className="mr-2 size-4" />
                                  Memulai sesi...
                                </>
                              ) : (
                                <>
                                  <Play className="mr-2 h-4 w-4" />
                                  Mulai Pelaporan
                                </>
                              )}
                            </Button>
                          )}

                          {info.status === "draft" && info.sessionId && (
                            <Button
                              size="lg"
                              variant="secondary"
                              onClick={() => handleContinue(info.sessionId!)}
                              className="w-full h-11 font-medium"
                            >
                              Lanjutkan Upload Bukti
                              <ChevronRight className="ml-2 h-4 w-4" />
                            </Button>
                          )}

                          {(info.status === "completed" ||
                            info.status === "issue") &&
                            info.sessionId && (
                              <Button
                                size="default"
                                variant="outline"
                                onClick={() => handleContinue(info.sessionId!)}
                                className="w-full h-10"
                              >
                                Lihat Bukti Terkirim
                                <ChevronRight className="ml-2 h-4 w-4" />
                              </Button>
                            )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
