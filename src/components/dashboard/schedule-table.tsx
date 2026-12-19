"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Clock,
  CheckCircle,
  AlertCircle,
  XCircle,
  MoreHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import type { ScheduleSummary } from "@/hooks/use-schedules";

interface ScheduleTableProps {
  schedules: ScheduleSummary[];
  startIndex?: number;
}

type SortField = "program" | "division" | "time" | "status" | null;
type SortDirection = "asc" | "desc";

function SortIcon({
  field,
  sortField,
  sortDirection,
}: {
  field: SortField;
  sortField: SortField;
  sortDirection: SortDirection;
}) {
  if (sortField !== field) {
    return <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />;
  }
  return sortDirection === "asc" ? (
    <ArrowUp className="ml-1.5 h-3.5 w-3.5" />
  ) : (
    <ArrowDown className="ml-1.5 h-3.5 w-3.5" />
  );
}

export function getScheduleStatusBadge(sessions: ScheduleSummary["sessions"]) {
  if (sessions.length === 0) {
    return <Badge variant="outline">Belum dimulai</Badge>;
  }
  const session = sessions[0];
  switch (session.status) {
    case "DRAFT":
      return (
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
        >
          Sedang berjalan
        </Badge>
      );
    case "COMPLETED":
      return (
        <Badge
          variant="outline"
          className="border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
        >
          Selesai
        </Badge>
      );
    case "COMPLETED_WITH_ISSUE":
      return (
        <Badge
          variant="outline"
          className="border-orange-500/40 bg-orange-500/15 text-orange-700 dark:text-orange-300"
        >
          Kendala
        </Badge>
      );
    case "NOT_EXECUTED":
      return <Badge variant="destructive">Tidak terlaksana</Badge>;
    default:
      return <Badge variant="outline">Unknown</Badge>;
  }
}

export function ScheduleStatusIcon({
  sessions,
}: {
  sessions: ScheduleSummary["sessions"];
}) {
  if (sessions.length === 0) {
    return <Clock className="h-4 w-4 text-muted-foreground" />;
  }
  const session = sessions[0];
  switch (session.status) {
    case "DRAFT":
      return <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    case "COMPLETED":
      return (
        <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
      );
    case "COMPLETED_WITH_ISSUE":
      return (
        <AlertCircle className="h-4 w-4 text-orange-600 dark:text-orange-400" />
      );
    case "NOT_EXECUTED":
      return <XCircle className="h-4 w-4 text-destructive" />;
    default:
      return <Clock className="h-4 w-4 text-muted-foreground" />;
  }
}

export function ScheduleTable({
  schedules,
  startIndex = 1,
}: ScheduleTableProps) {
  const [sortField, setSortField] = useState<SortField>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const sortedSchedules = useMemo(() => {
    if (!sortField) return schedules;

    return [...schedules].sort((a, b) => {
      let compareValue = 0;

      switch (sortField) {
        case "program":
          compareValue = a.program.name.localeCompare(b.program.name);
          break;
        case "division":
          compareValue = a.program.division.name.localeCompare(
            b.program.division.name
          );
          break;
        case "time": {
          const timeA = a.program.scheduleTime || "99:99";
          const timeB = b.program.scheduleTime || "99:99";
          compareValue = timeA.localeCompare(timeB);
          break;
        }
        case "status": {
          const statusA = a.sessions[0]?.status || "PENDING";
          const statusB = b.sessions[0]?.status || "PENDING";
          compareValue = statusA.localeCompare(statusB);
          break;
        }
      }

      return sortDirection === "asc" ? compareValue : -compareValue;
    });
  }, [schedules, sortField, sortDirection]);

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[880px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-14 text-center">No</TableHead>
            <TableHead>
              <Button
                variant="ghost"
                onClick={() => handleSort("program")}
                className="flex items-center hover:bg-transparent px-0 font-semibold"
              >
                Program
                <SortIcon
                  field="program"
                  sortField={sortField}
                  sortDirection={sortDirection}
                />
              </Button>
            </TableHead>
            <TableHead>
              <Button
                variant="ghost"
                onClick={() => handleSort("division")}
                className="flex items-center hover:bg-transparent px-0 font-semibold"
              >
                Departemen
                <SortIcon
                  field="division"
                  sortField={sortField}
                  sortDirection={sortDirection}
                />
              </Button>
            </TableHead>
            <TableHead>
              <Button
                variant="ghost"
                onClick={() => handleSort("time")}
                className="flex items-center hover:bg-transparent px-0 font-semibold"
              >
                Waktu
                <SortIcon
                  field="time"
                  sortField={sortField}
                  sortDirection={sortDirection}
                />
              </Button>
            </TableHead>
            <TableHead>PIC</TableHead>
            <TableHead>
              <Button
                variant="ghost"
                onClick={() => handleSort("status")}
                className="flex items-center hover:bg-transparent px-0 font-semibold"
              >
                Status
                <SortIcon
                  field="status"
                  sortField={sortField}
                  sortDirection={sortDirection}
                />
              </Button>
            </TableHead>
            <TableHead className="w-16 text-right">Aksi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedSchedules.map((schedule, index) => {
            const rowNumber = startIndex + index;
            const session = schedule.sessions[0];
            return (
              <TableRow key={schedule.id}>
                <TableCell className="text-center text-muted-foreground tabular-nums">
                  {rowNumber}
                </TableCell>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2.5">
                    <ScheduleStatusIcon sessions={schedule.sessions} />
                    <span>{schedule.program.name}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-normal">
                    {schedule.program.division.name}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {schedule.program.scheduleTime || "--:--"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {session?.user?.name || "-"}
                </TableCell>
                <TableCell>{getScheduleStatusBadge(schedule.sessions)}</TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Menu aksi ${schedule.program.name}`}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {session &&
                        ["COMPLETED", "COMPLETED_WITH_ISSUE"].includes(
                          session.status
                        ) && (
                          <DropdownMenuItem asChild>
                            <Link href={`/dashboard/sessions/${session.id}`}>
                              Lihat Bukti
                            </Link>
                          </DropdownMenuItem>
                        )}
                      {session?.status === "DRAFT" && (
                        <DropdownMenuItem asChild>
                          <Link href={`/dashboard/sessions/${session.id}`}>
                            Monitor Progress
                          </Link>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem asChild>
                        <Link href="/dashboard/programs">
                          Lihat Detail Program
                        </Link>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
