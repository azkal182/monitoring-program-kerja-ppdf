"use client";

import { useState } from "react";
import Link from "next/link";
import { format, subDays, addDays, subMonths, addMonths } from "date-fns";
import { id } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Calendar, Download } from "lucide-react";

import { useDailyMonitoring, useMonthlyMonitoring } from "@/hooks/use-monitoring";
import { QuickStats } from "@/components/monitoring/quick-stats";
import {
  DivisionAccordion,
  type MonitoringDivision,
} from "@/components/monitoring/division-accordion";
import { MonthlyTrendChart } from "@/components/monitoring/monthly-trend-chart";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { PageContent } from "@/components/dashboard/page-content";
import { EmptyState, LoadingState } from "@/components/dashboard/page-state";

export default function MonitoringPage() {
  const [period, setPeriod] = useState<"daily" | "monthly">("daily");
  const [currentDate, setCurrentDate] = useState(new Date());

  const dateStr = format(currentDate, "yyyy-MM-dd");
  const monthStr = format(currentDate, "yyyy-MM");

  const { data: dailyData, isLoading: dailyLoading } = useDailyMonitoring(
    period === "daily" ? dateStr : undefined
  );
  const { data: monthlyData, isLoading: monthlyLoading } = useMonthlyMonitoring(
    period === "monthly" ? monthStr : undefined
  );

  const isLoading = period === "daily" ? dailyLoading : monthlyLoading;
  const stats = period === "daily" ? dailyData : monthlyData;

  const handlePrevious = () => {
    setCurrentDate((prev) =>
      period === "daily" ? subDays(prev, 1) : subMonths(prev, 1)
    );
  };

  const handleNext = () => {
    setCurrentDate((prev) =>
      period === "daily" ? addDays(prev, 1) : addMonths(prev, 1)
    );
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const displayDate =
    period === "daily"
      ? format(currentDate, "EEEE, dd MMMM yyyy", { locale: id })
      : format(currentDate, "MMMM yyyy", { locale: id });

  return (
    <PageContent
      title="Monitoring Program Kerja"
      description="Pantau keterlaksanaan program kerja harian dan rekap bulanan per departemen."
    >
      <Tabs
        value={period}
        onValueChange={(v) => setPeriod(v as "daily" | "monthly")}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="daily">Harian</TabsTrigger>
            <TabsTrigger value="monthly">Bulanan</TabsTrigger>
          </TabsList>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Button
                variant="outline"
                size="icon"
                onClick={handlePrevious}
                className="shrink-0"
                aria-label="Sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <div className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md border bg-card px-3 py-2 sm:min-w-[260px]">
                <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate text-sm font-medium">
                  {displayDate}
                </span>
              </div>

              <Button
                variant="outline"
                size="icon"
                onClick={handleNext}
                className="shrink-0"
                aria-label="Berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {period === "daily" ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleToday}
                className="w-full sm:w-auto"
              >
                Hari Ini
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                asChild
              >
                <Link
                  href={`/api/reports/monthly/pdf?month=${monthStr}`}
                  target="_blank"
                  className="justify-center"
                >
                  <Download className="mr-2 h-4 w-4" />
                  Export PDF
                </Link>
              </Button>
            )}
          </div>
        </div>

        {isLoading ? (
          <LoadingState label="Memuat data monitoring..." />
        ) : !stats ? (
          <EmptyState
            title="Tidak ada data monitoring"
            description="Belum ada jadwal monitoring untuk periode yang dipilih."
          />
        ) : (
          <>
            <TabsContent value="daily" className="mt-6 space-y-6">
              <QuickStats stats={stats.overview} />

              <div className="space-y-4">
                <h2 className="text-lg font-semibold">
                  Breakdown per Departemen
                </h2>
                {"byDivision" in stats &&
                stats.byDivision.length > 0 &&
                "programs" in stats.byDivision[0] ? (
                  <DivisionAccordion
                    divisions={stats.byDivision as MonitoringDivision[]}
                  />
                ) : (
                  <EmptyState
                    title="Belum ada jadwal harian"
                    description="Tidak ada program kerja terjadwal pada tanggal ini."
                  />
                )}
              </div>
            </TabsContent>

            <TabsContent value="monthly" className="mt-6 space-y-6">
              <QuickStats stats={stats.overview} />

              {"dailyTrend" in stats && stats.dailyTrend.length > 0 && (
                <MonthlyTrendChart data={stats.dailyTrend} />
              )}

              <div className="space-y-4">
                <h2 className="text-lg font-semibold">
                  Breakdown per Departemen
                </h2>
                {"byDivision" in stats && stats.byDivision.length > 0 ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    {stats.byDivision.map((division) => (
                      <Card key={division.divisionId}>
                        <CardContent className="space-y-3 p-5">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-semibold">
                              {division.divisionName}
                            </h3>
                            <span className="text-xl font-bold">
                              {division.completionRate}%
                            </span>
                          </div>

                          <Progress
                            value={division.completionRate}
                            className="h-2"
                          />

                          <p className="text-xs text-muted-foreground">
                            {division.completed + division.completedWithIssue}/
                            {division.total} jadwal terlaksana
                          </p>

                          <div className="grid grid-cols-2 gap-2.5 pt-1">
                            {division.completed > 0 && (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-emerald-500/10 px-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                                  {division.completed}
                                </span>
                                <span className="text-muted-foreground">
                                  Selesai
                                </span>
                              </div>
                            )}

                            {division.completedWithIssue > 0 && (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-amber-500/10 px-1.5 font-semibold text-amber-600 dark:text-amber-400">
                                  {division.completedWithIssue}
                                </span>
                                <span className="text-muted-foreground">
                                  Kendala
                                </span>
                              </div>
                            )}

                            {division.notExecuted > 0 && (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-destructive/10 px-1.5 font-semibold text-destructive">
                                  {division.notExecuted}
                                </span>
                                <span className="text-muted-foreground">
                                  Gagal
                                </span>
                              </div>
                            )}

                            {division.pending > 0 && (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-muted px-1.5 font-semibold text-muted-foreground">
                                  {division.pending}
                                </span>
                                <span className="text-muted-foreground">
                                  Menunggu
                                </span>
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="Tidak ada data departemen"
                    description="Belum ada jadwal monitoring pada bulan ini."
                  />
                )}
              </div>
            </TabsContent>
          </>
        )}
      </Tabs>
    </PageContent>
  );
}
