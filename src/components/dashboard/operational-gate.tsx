"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Info, Rocket } from "lucide-react";

import { useSystemPeriodState } from "@/hooks/use-period-state";
import { OperationalLockNotice } from "@/components/shared/operational-lock-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/dashboard/page-state";

const OPERATIONAL_ONLY_PREFIXES = [
  "/dashboard/schedules",
  "/dashboard/calendar",
  "/dashboard/deadlines",
  "/dashboard/agendas",
  "/dashboard/tasks",
  "/dashboard/today",
  "/dashboard/monitoring",
];

interface OperationalGateProps {
  children: React.ReactNode;
  area: "dashboard" | "field";
}

export function OperationalGate({ children, area }: OperationalGateProps) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const isField = area === "field";
  const isProgramsRoute = pathname.startsWith("/dashboard/programs");
  const isOperationalRoute = OPERATIONAL_ONLY_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  const needsCheck = isField || isProgramsRoute || isOperationalRoute;
  const { data: periodState, isLoading } = useSystemPeriodState();

  if (!needsCheck) {
    return <>{children}</>;
  }

  if (isLoading || !periodState) {
    return <LoadingState label="Memeriksa status periode aktif..." />;
  }

  if (isField && !periodState.hasOperational) {
    return <OperationalLockNotice state={periodState} mode="field" />;
  }

  if (isOperationalRoute && !periodState.hasOperational) {
    return <OperationalLockNotice state={periodState} mode="operational" />;
  }

  if (isProgramsRoute && !periodState.canManagePrograms) {
    return <OperationalLockNotice state={periodState} mode="programs" />;
  }

  if (
    isProgramsRoute &&
    !periodState.hasOperational &&
    periodState.preparingPeriod?.status === "PLANNING"
  ) {
    return (
      <div className="space-y-4">
        <Alert className="border-sky-300 bg-sky-50/70 text-sky-950 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-100">
          <Info className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <AlertTitle>
                Masa Raker — Penyusunan Program Kerja (
                {periodState.preparingPeriod.name})
              </AlertTitle>
              <AlertDescription className="text-xs">
                Program kerja yang Anda input sekarang masuk ke rencana periode{" "}
                <strong>{periodState.preparingPeriod.name}</strong>. Jadwal
                harian &amp; pelaporan akan otomatis aktif setelah Admin
                menekan tombol <strong>Mulai Operasional</strong>.
              </AlertDescription>
            </div>
            {isAdmin && (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="w-fit shrink-0 bg-background"
              >
                <Link href="/dashboard/kepengurusan">
                  <Rocket className="mr-1.5 h-3.5 w-3.5" />
                  Mulai Operasional
                </Link>
              </Button>
            )}
          </div>
        </Alert>
        {children}
      </div>
    );
  }

  return <>{children}</>;
}
