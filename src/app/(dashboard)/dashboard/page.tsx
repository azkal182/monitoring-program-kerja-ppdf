import { auth } from "@/lib/auth";
import Link from "next/link";
import {
  Building2,
  Users,
  ClipboardList,
  CheckCircle,
  CalendarDays,
  Bell,
  CalendarClock,
  ArrowRight,
  BarChart3,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { PageContent } from "@/components/dashboard/page-content";
import prisma from "@/lib/prisma";
import {
  endOfJakartaDayUtc,
  endOfJakartaMonthUtc,
  formatInJakarta,
  getJakartaDateKey,
  startOfJakartaDayUtc,
  startOfJakartaMonthUtc,
} from "@/lib/timezone";
import { formatDate } from "@/lib/utils";

type UpcomingEvent = {
  type: "AGENDA" | "MONTHLY";
  id: string;
  name: string;
  sortDate: Date;
  dateInfo: string;
  subtitle: string;
};

async function getStats(divisionId?: string | null) {
  const todayStart = startOfJakartaDayUtc();
  const todayEnd = endOfJakartaDayUtc();
  const divisionFilter = divisionId ? { program: { divisionId } } : {};

  const [
    divisionCount,
    userCount,
    programCount,
    todaySchedulesTotal,
    todaySchedulesCompleted,
  ] = await Promise.all([
    prisma.division.count({ where: { isActive: true } }),
    prisma.user.count(),
    prisma.program.count({
      where: {
        isActive: true,
        ...(divisionId ? { divisionId } : {}),
      },
    }),
    prisma.scheduleInstance.count({
      where: {
        date: { gte: todayStart, lte: todayEnd },
        ...divisionFilter,
      },
    }),
    prisma.scheduleInstance.count({
      where: {
        date: { gte: todayStart, lte: todayEnd },
        ...divisionFilter,
        sessions: {
          some: {
            status: { in: ["COMPLETED", "COMPLETED_WITH_ISSUE"] },
          },
        },
      },
    }),
  ]);

  const completionRate =
    todaySchedulesTotal > 0
      ? Math.round((todaySchedulesCompleted / todaySchedulesTotal) * 100)
      : 0;

  return {
    divisionCount,
    userCount,
    programCount,
    todaySchedulesTotal,
    todaySchedulesCompleted,
    completionRate,
  };
}

async function getDeadlines() {
  const monthStart = startOfJakartaMonthUtc(new Date());
  const monthEnd = endOfJakartaMonthUtc(new Date());

  return prisma.deadline.findMany({
    where: {
      dueDate: { gte: monthStart, lte: monthEnd },
    },
    select: {
      id: true,
      title: true,
      description: true,
      dueDate: true,
      completed: true,
      customDivision: true,
      division: { select: { name: true } },
    },
    orderBy: [{ completed: "asc" }, { dueDate: "asc" }, { title: "asc" }],
    take: 5,
  });
}

async function getAgendaAndMonthlyPrograms() {
  const today = new Date();
  const todayDateStr = getJakartaDateKey(today);
  const todayDayOfMonth = parseInt(formatInJakarta(today, "d"), 10);
  const currentMonthNum = parseInt(formatInJakarta(today, "M"), 10);
  const currentYearNum = parseInt(formatInJakarta(today, "yyyy"), 10);

  const [agendas, monthlyPrograms] = await Promise.all([
    prisma.agenda.findMany({
      where: { quarter: { active: true } },
      orderBy: { date: "asc" },
    }),
    prisma.program.findMany({
      where: { isActive: true, scheduleType: "MONTHLY" },
      include: { division: true },
    }),
  ]);

  const upcomingEvents: UpcomingEvent[] = [];

  for (const a of agendas) {
    const agendaDate = new Date(`${a.date}T12:00:00Z`);
    const agendaDateStr = getJakartaDateKey(agendaDate);
    if (agendaDateStr >= todayDateStr) {
      upcomingEvents.push({
        type: "AGENDA",
        id: `A-${a.id}`,
        name: a.name,
        sortDate: agendaDate,
        dateInfo:
          agendaDateStr === todayDateStr
            ? "Hari Ini"
            : formatInJakarta(agendaDate, "dd MMM yyyy"),
        subtitle: "Agenda Utama",
      });
    }
  }

  for (const p of monthlyPrograms) {
    for (const day of p.scheduleMonthDays) {
      if (day >= todayDayOfMonth) {
        const sortDate = new Date(
          Date.UTC(currentYearNum, currentMonthNum - 1, day, 12)
        );
        upcomingEvents.push({
          type: "MONTHLY",
          id: `M-${p.id}-${day}`,
          name: p.name,
          sortDate,
          dateInfo:
            day === todayDayOfMonth
              ? "Hari Ini"
              : formatInJakarta(sortDate, "dd MMM yyyy"),
          subtitle: p.division.name,
        });
      }
    }
  }

  upcomingEvents.sort((a, b) => a.sortDate.getTime() - b.sortDate.getTime());
  return upcomingEvents.slice(0, 5);
}

export default async function DashboardPage() {
  const session = await auth();
  const isAdmin = session?.user?.role === "ADMIN";
  const scopedDivisionId = isAdmin ? null : session?.user?.divisionId;

  const [stats, deadlines, agendaAndPrograms] = await Promise.all([
    getStats(scopedDivisionId),
    getDeadlines(),
    getAgendaAndMonthlyPrograms(),
  ]);
  const monthLabel = formatInJakarta(new Date(), "MMMM yyyy");

  return (
    <PageContent
      title="Dashboard"
      description={`Selamat datang kembali, ${session?.user?.name ?? "Pengguna"}!`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard/calendar">
              <CalendarDays className="mr-2 h-4 w-4" />
              Kalender
            </Link>
          </Button>
          {isAdmin && (
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/push-notifications">
                <Bell className="mr-2 h-4 w-4" />
                Notifikasi Push
              </Link>
            </Button>
          )}
          <Button asChild size="sm">
            <Link href="/dashboard/monitoring">
              <BarChart3 className="mr-2 h-4 w-4" />
              Lihat Monitoring
            </Link>
          </Button>
        </div>
      }
    >
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Departemen Aktif
            </CardTitle>
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Building2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.divisionCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Unit kerja / kabinet aktif
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Pengguna
            </CardTitle>
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Users className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.userCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Akun terdaftar di sistem
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Program Aktif
            </CardTitle>
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <ClipboardList className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.programCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {isAdmin ? "Total seluruh departemen" : "Program departemen Anda"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Selesai Hari Ini
            </CardTitle>
            <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats.todaySchedulesCompleted}
              <span className="text-sm font-normal text-muted-foreground">
                {" "}
                / {stats.todaySchedulesTotal}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {stats.completionRate}% jadwal hari ini terlaksana
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Progress Hari Ini */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Progres Hari Ini</CardTitle>
                <CardDescription>
                  Ringkasan keterlaksanaan jadwal hari ini
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link href="/dashboard/schedules">
                  Jadwal
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-bold tracking-tight">
                  {stats.completionRate}%
                </span>
                <span className="text-xs text-muted-foreground">
                  {stats.todaySchedulesCompleted} dari{" "}
                  {stats.todaySchedulesTotal} jadwal
                </span>
              </div>
              <Progress value={stats.completionRate} className="h-2" />
              <p className="text-xs text-muted-foreground">
                {stats.todaySchedulesTotal === 0
                  ? "Belum ada jadwal ter-generate untuk hari ini."
                  : stats.todaySchedulesTotal - stats.todaySchedulesCompleted ===
                      0
                    ? "Seluruh program kerja hari ini telah dilaporkan."
                    : `Tersisa ${
                        stats.todaySchedulesTotal -
                        stats.todaySchedulesCompleted
                      } program kerja yang belum dilaporkan.`}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 border-t pt-3">
              <Button asChild variant="outline" size="sm" className="flex-1">
                <Link href="/dashboard/tasks">Lihat Tugas</Link>
              </Button>
              <Button asChild size="sm" className="flex-1">
                <Link href="/dashboard/monitoring">Detail Monitoring</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Jadwal Mendatang */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Jadwal Mendatang</CardTitle>
                <CardDescription>
                  Agenda & program bulanan terdekat
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link href="/dashboard/calendar">
                  Kalender
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {agendaAndPrograms.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Tidak ada agenda atau program bulanan dalam waktu dekat.
              </p>
            ) : (
              <ul className="space-y-3">
                {agendaAndPrograms.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 rounded-lg border p-2.5"
                  >
                    <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="truncate text-sm font-medium">
                        {item.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <Badge
                          variant={
                            item.type === "AGENDA" ? "secondary" : "outline"
                          }
                          className="h-5 px-1.5 text-[11px]"
                        >
                          {item.type === "AGENDA" ? "Agenda" : "Bulanan"}
                        </Badge>
                        <span>{item.dateInfo}</span>
                        {item.type === "MONTHLY" && (
                          <span>• {item.subtitle}</span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Deadline Bulan Ini */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-primary" />
                  Deadline {monthLabel}
                </CardTitle>
                <CardDescription>
                  Target yang perlu diselesaikan bulan ini
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link href="/dashboard/deadlines">
                  Semua
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {deadlines.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Tidak ada deadline bulan ini.
              </p>
            ) : (
              deadlines.map((deadline) => (
                <div
                  key={deadline.id}
                  className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-sm"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="truncate font-medium">{deadline.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(deadline.dueDate)} •{" "}
                      {deadline.customDivision ??
                        deadline.division?.name ??
                        "Umum"}
                    </div>
                  </div>
                  <Badge
                    variant={deadline.completed ? "default" : "outline"}
                    className="shrink-0 text-[11px]"
                  >
                    {deadline.completed ? "Selesai" : "Belum"}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </PageContent>
  );
}
