import Link from "next/link";
import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  ArrowRight,
  ListChecks,
} from "lucide-react";

import { PageContent } from "@/components/dashboard/page-content";
import { EmptyState } from "@/components/dashboard/page-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  endOfJakartaDayUtc,
  formatInJakarta,
  startOfJakartaDayUtc,
} from "@/lib/timezone";
import { formatDate } from "@/lib/utils";

export default async function TasksPage() {
  const session = await auth();
  const isAdmin = session?.user?.role === "ADMIN";
  const divisionFilter =
    !isAdmin && session?.user?.divisionId
      ? { program: { divisionId: session.user.divisionId } }
      : {};

  const todayStart = startOfJakartaDayUtc();
  const todayEnd = endOfJakartaDayUtc();

  const [pendingSchedules, pendingDeadlines, pendingAgendas] = await Promise.all(
    [
      prisma.scheduleInstance.findMany({
        where: {
          date: { gte: todayStart, lte: todayEnd },
          ...divisionFilter,
          sessions: {
            none: {
              status: {
                in: ["COMPLETED", "COMPLETED_WITH_ISSUE", "NOT_EXECUTED"],
              },
            },
          },
        },
        include: {
          program: {
            include: { division: { select: { name: true } } },
          },
          sessions: {
            select: { id: true, status: true },
          },
        },
        orderBy: [
          { program: { scheduleTime: "asc" } },
          { program: { name: "asc" } },
        ],
      }),
      prisma.deadline.findMany({
        where: {
          OR: [{ completed: false }, { completed: null }],
          ...(!isAdmin && session?.user?.divisionId
            ? { divisionId: session.user.divisionId }
            : {}),
        },
        include: { division: { select: { name: true } } },
        orderBy: [{ dueDate: "asc" }, { title: "asc" }],
        take: 25,
      }),
      prisma.agenda.findMany({
        where: {
          OR: [{ completed: false }, { completed: null }],
          quarter: { active: true },
        },
        include: { quarter: { select: { name: true } } },
        orderBy: [{ date: "asc" }, { name: "asc" }],
        take: 25,
      }),
    ]
  );

  return (
    <PageContent
      title="Tugas Operasional"
      description="Daftar program kerja hari ini, deadline, dan agenda aktif yang masih perlu diselesaikan."
    >
      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Jadwal Hari Ini Belum Selesai</CardDescription>
            <CardTitle className="text-2xl">
              {pendingSchedules.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Perlu pelaporan / penyelesaian hari ini
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Deadline Belum Selesai</CardDescription>
            <CardTitle className="text-2xl">
              {pendingDeadlines.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Target aktif yang menunggu penyelesaian
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Agenda Kuartal Aktif</CardDescription>
            <CardTitle className="text-2xl">{pendingAgendas.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Agenda berjalan yang belum ditandai selesai
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="schedules" className="space-y-4">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="schedules" className="gap-1.5">
            <ClipboardList className="h-4 w-4" />
            Jadwal Hari Ini ({pendingSchedules.length})
          </TabsTrigger>
          <TabsTrigger value="deadlines" className="gap-1.5">
            <CalendarClock className="h-4 w-4" />
            Deadline ({pendingDeadlines.length})
          </TabsTrigger>
          <TabsTrigger value="agendas" className="gap-1.5">
            <ListChecks className="h-4 w-4" />
            Agenda ({pendingAgendas.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="schedules">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Program Hari Ini Belum Selesai</CardTitle>
                <CardDescription>
                  Jadwal tanggal {formatDate(new Date())} yang masih menunggu
                  pelaporan.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={isAdmin ? "/dashboard/schedules" : "/field/today"}>
                  {isAdmin ? "Buka Jadwal" : "Buka Laporan Lapangan"}
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {pendingSchedules.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="size-5 text-emerald-600" />}
                  title="Semua jadwal hari ini sudah selesai"
                  description="Tidak ada program kerja hari ini yang tertunda."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">No</TableHead>
                        <TableHead>Program</TableHead>
                        <TableHead>Departemen</TableHead>
                        <TableHead>Jam</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingSchedules.map((s, idx) => (
                        <TableRow key={s.id}>
                          <TableCell className="text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-medium">
                            {s.program.name}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {s.program.division.name}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {s.program.scheduleTime || "--:--"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">
                              {s.sessions[0]?.status === "DRAFT"
                                ? "Sedang berjalan"
                                : "Belum dimulai"}
                            </Badge>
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

        <TabsContent value="deadlines">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Deadline Belum Selesai</CardTitle>
                <CardDescription>
                  Daftar target deadline yang masih aktif.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/deadlines">
                  Kelola Deadline
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {pendingDeadlines.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="size-5 text-emerald-600" />}
                  title="Tidak ada deadline tertunda"
                  description="Semua deadline telah ditandai selesai."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">No</TableHead>
                        <TableHead>Judul</TableHead>
                        <TableHead>Departemen</TableHead>
                        <TableHead>Batas Waktu</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingDeadlines.map((d, idx) => (
                        <TableRow key={d.id}>
                          <TableCell className="text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-medium">
                            {d.title}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {d.customDivision ?? d.division?.name ?? "Umum"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatDate(d.dueDate)}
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

        <TabsContent value="agendas">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Agenda Belum Selesai</CardTitle>
                <CardDescription>
                  Agenda pada kuartal aktif yang belum diselesaikan.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/dashboard/agendas">
                  Kelola Agenda
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {pendingAgendas.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="size-5 text-emerald-600" />}
                  title="Tidak ada agenda tertunda"
                  description="Semua agenda kuartal aktif telah diselesaikan."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">No</TableHead>
                        <TableHead>Agenda</TableHead>
                        <TableHead>PJ Umum</TableHead>
                        <TableHead>Tanggal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingAgendas.map((a, idx) => (
                        <TableRow key={a.id}>
                          <TableCell className="text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-medium">
                            {a.name}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {a.personResponsible}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatInJakarta(
                              new Date(`${a.date}T12:00:00Z`),
                              "dd MMM yyyy"
                            )}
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
      </Tabs>
    </PageContent>
  );
}
