"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Lock,
  CheckCircle2,
  ClipboardList,
  UsersRound,
  Rocket,
  Clock,
} from "lucide-react";

import type { SystemPeriodStateResponse } from "@/hooks/use-period-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface OperationalLockNoticeProps {
  state: SystemPeriodStateResponse;
  mode: "operational" | "programs" | "field";
}

export function OperationalLockNotice({
  state,
  mode,
}: OperationalLockNoticeProps) {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const isAdmin = role === "ADMIN";
  const isCoordinator = role === "KOORDINATOR";

  const title =
    mode === "programs" ? state.programLockTitle : state.lockTitle;
  const description =
    mode === "programs" ? state.programLockReason : state.lockReason;

  const isPlanningStage = state.stage === "PLANNING_ONLY";
  const isConsolidationStage = state.stage === "CONSOLIDATION_ONLY";

  const steps = [
    {
      label: "1. Konsolidasi Pengurus",
      done: isPlanningStage,
      current: isConsolidationStage || state.stage === "NO_PERIOD",
    },
    {
      label: "2. Raker (Program Kerja)",
      done: false,
      current: isPlanningStage,
    },
    {
      label: "3. Operasional Aktif",
      done: false,
      current: false,
    },
  ];

  return (
    <div className="flex min-h-[55vh] items-center justify-center py-6">
      <Card className="w-full max-w-xl border-amber-300/70 bg-card shadow-sm dark:border-amber-800/70">
        <CardHeader className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Lock className="h-6 w-6" />
          </div>
          <div className="flex justify-center">
            <Badge
              variant="outline"
              className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
            >
              {isPlanningStage
                ? "Tahap Raker — Penyusunan Program Kerja"
                : isConsolidationStage
                  ? "Tahap Konsolidasi Pengurus"
                  : "Periode Belum Dibuat"}
            </Badge>
          </div>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            {description}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* 3-Step Progress Indicator */}
          <div className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-3">
            {steps.map((step) => (
              <div
                key={step.label}
                className="flex items-center gap-2 text-xs font-medium"
              >
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : step.current ? (
                  <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                ) : (
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-muted-foreground/40" />
                )}
                <span
                  className={
                    step.done
                      ? "text-emerald-700 dark:text-emerald-300"
                      : step.current
                        ? "text-foreground"
                        : "text-muted-foreground"
                  }
                >
                  {step.label}
                </span>
              </div>
            ))}
          </div>

          {/* Action buttons based on role & stage */}
          {mode !== "field" && (isAdmin || isCoordinator) && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {isPlanningStage && mode === "operational" && (
                <Button asChild size="sm">
                  <Link href="/dashboard/programs">
                    <ClipboardList className="mr-2 h-4 w-4" />
                    Buka Program Kerja (Raker)
                  </Link>
                </Button>
              )}

              {isAdmin && isPlanningStage && (
                <Button asChild size="sm" variant="outline">
                  <Link href="/dashboard/kepengurusan">
                    <Rocket className="mr-2 h-4 w-4" />
                    Aktifkan Operasional
                  </Link>
                </Button>
              )}

              {!isPlanningStage && (
                <Button asChild size="sm">
                  <Link href="/dashboard/kepengurusan">
                    <UsersRound className="mr-2 h-4 w-4" />
                    Buka Halaman Kepengurusan
                  </Link>
                </Button>
              )}
            </div>
          )}

          {mode === "field" && (
            <p className="text-center text-xs text-muted-foreground">
              Silakan tunggu informasi dari Admin atau Koordinator setelah
              periode baru resmi beroperasi.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
