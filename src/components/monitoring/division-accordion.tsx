import Link from "next/link";
import { CheckCircle, AlertTriangle, XCircle, Clock, Bot } from "lucide-react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/dashboard/page-state";

interface Program {
  scheduleId: string;
  programId: string;
  programName: string;
  scheduleTime: string | null;
  status: "completed" | "issue" | "failed" | "pending";
  userId: string | null;
  userName: string | null;
  submittedAt: Date | string | null;
  sessionId: string | null;
  isAutoCreated: boolean;
}

export interface MonitoringDivision {
  divisionId: string;
  divisionName: string;
  total: number;
  completed: number;
  completedWithIssue: number;
  notExecuted: number;
  pending: number;
  completionRate: number;
  programs: Program[];
}

interface DivisionAccordionProps {
  divisions: MonitoringDivision[];
}

function getStatusBadge(status: Program["status"], isAutoCreated: boolean) {
  const configs = {
    completed: {
      label: isAutoCreated ? "Auto-completed" : "Selesai",
      icon: isAutoCreated ? Bot : CheckCircle,
      className: isAutoCreated
        ? "border-sky-300 bg-sky-500/10 text-sky-700 dark:border-sky-800 dark:text-sky-300"
        : "border-emerald-300 bg-emerald-500/10 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300",
    },
    issue: {
      label: "Selesai (kendala)",
      icon: AlertTriangle,
      className:
        "border-amber-300 bg-amber-500/10 text-amber-700 dark:border-amber-800 dark:text-amber-300",
    },
    failed: {
      label: "Tidak Terlaksana",
      icon: XCircle,
      className:
        "border-destructive/30 bg-destructive/10 text-destructive",
    },
    pending: {
      label: "Belum Terlaksana",
      icon: Clock,
      className: "border-border bg-muted text-muted-foreground",
    },
  };

  const config = configs[status];
  const Icon = config.icon;

  return (
    <Badge variant="outline" className={`${config.className} gap-1`}>
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
}

function formatTime(date: Date | string | null) {
  if (!date) return "-";
  return new Date(date).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

export function DivisionAccordion({ divisions }: DivisionAccordionProps) {
  if (divisions.length === 0) {
    return (
      <EmptyState
        title="Tidak ada data departemen"
        description="Belum ada jadwal monitoring untuk tanggal ini."
      />
    );
  }

  return (
    <Accordion type="multiple" className="space-y-3">
      {divisions.map((division) => (
        <AccordionItem
          key={division.divisionId}
          value={division.divisionId}
          className="rounded-lg border bg-card"
        >
          <AccordionTrigger className="px-4 py-4 hover:no-underline sm:px-6">
            <div className="flex flex-1 items-center justify-between gap-4 pr-3">
              <div className="flex-1 space-y-2 text-left">
                <h3 className="text-base font-semibold sm:text-lg">
                  {division.divisionName}
                </h3>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
                  <span className="font-medium text-foreground">
                    {division.completed + division.completedWithIssue}/
                    {division.total} terlaksana
                  </span>

                  <div className="flex items-center gap-3">
                    {division.completed > 0 && (
                      <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle className="h-3.5 w-3.5" />
                        {division.completed}
                      </span>
                    )}
                    {division.completedWithIssue > 0 && (
                      <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {division.completedWithIssue}
                      </span>
                    )}
                    {division.notExecuted > 0 && (
                      <span className="flex items-center gap-1 text-destructive">
                        <XCircle className="h-3.5 w-3.5" />
                        {division.notExecuted}
                      </span>
                    )}
                    {division.pending > 0 && (
                      <span className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        {division.pending}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex min-w-[96px] flex-col items-end gap-1.5 sm:min-w-[120px]">
                <p className="text-2xl font-bold sm:text-3xl">
                  {division.completionRate}%
                </p>
                <Progress value={division.completionRate} className="h-2 w-full" />
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent>
            <div className="px-4 pb-4 pt-1 sm:px-6">
              <div className="hidden overflow-x-auto lg:block">
                <Table className="min-w-[820px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">No</TableHead>
                      <TableHead>Program</TableHead>
                      <TableHead className="w-24">Waktu</TableHead>
                      <TableHead className="w-40">Status</TableHead>
                      <TableHead className="w-36">Petugas</TableHead>
                      <TableHead className="w-24">Submit</TableHead>
                      <TableHead className="w-32 text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {division.programs.map((program, idx) => (
                      <TableRow key={program.scheduleId}>
                        <TableCell className="text-muted-foreground">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-medium">
                          {program.programName}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {program.scheduleTime || "-"}
                        </TableCell>
                        <TableCell>
                          {getStatusBadge(
                            program.status,
                            program.isAutoCreated
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {program.userName || "-"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatTime(program.submittedAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          {program.sessionId && (
                            <Button size="sm" variant="ghost" asChild>
                              <Link
                                href={`/dashboard/sessions/${program.sessionId}`}
                              >
                                Lihat Detail
                              </Link>
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-3 lg:hidden">
                {division.programs.map((program, idx) => (
                  <Card key={program.scheduleId}>
                    <CardContent className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-medium">
                            {idx + 1}. {program.programName}
                          </h4>
                          {program.scheduleTime && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Jadwal: {program.scheduleTime}
                            </p>
                          )}
                        </div>
                        {getStatusBadge(
                          program.status,
                          program.isAutoCreated
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{program.userName || "Belum ada petugas"}</span>
                        <span>Submit: {formatTime(program.submittedAt)}</span>
                      </div>

                      {program.sessionId && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full"
                          asChild
                        >
                          <Link
                            href={`/dashboard/sessions/${program.sessionId}`}
                          >
                            Lihat Detail
                          </Link>
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
