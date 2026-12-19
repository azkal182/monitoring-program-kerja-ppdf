"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ScheduleSummary } from "@/hooks/use-schedules";
import {
  getScheduleStatusBadge,
  ScheduleStatusIcon,
} from "@/components/dashboard/schedule-table";

interface ScheduleCardsProps {
  schedules: ScheduleSummary[];
  startIndex?: number;
}

function getIconWrapperClass(sessions: ScheduleSummary["sessions"]) {
  if (sessions.length === 0) return "bg-muted";
  switch (sessions[0].status) {
    case "COMPLETED":
      return "bg-emerald-500/15";
    case "COMPLETED_WITH_ISSUE":
      return "bg-orange-500/15";
    case "NOT_EXECUTED":
      return "bg-destructive/15";
    case "DRAFT":
      return "bg-amber-500/15";
    default:
      return "bg-muted";
  }
}

export function ScheduleCards({
  schedules,
  startIndex = 1,
}: ScheduleCardsProps) {
  return (
    <div className="space-y-3">
      {schedules.map((schedule, index) => {
        const rowNumber = startIndex + index;
        const session = schedule.sessions[0];
        return (
          <Card key={schedule.id}>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${getIconWrapperClass(
                    schedule.sessions
                  )}`}
                >
                  <ScheduleStatusIcon sessions={schedule.sessions} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      #{rowNumber}
                    </span>
                    <div className="font-medium truncate">
                      {schedule.program.name}
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="text-xs font-normal">
                      {schedule.program.division.name}
                    </Badge>
                    <span className="tabular-nums">
                      {schedule.program.scheduleTime || "--:--"}
                    </span>
                    {session?.user && <span>• {session.user.name}</span>}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                {getScheduleStatusBadge(schedule.sessions)}
                {session &&
                  ["COMPLETED", "COMPLETED_WITH_ISSUE", "DRAFT"].includes(
                    session.status
                  ) && (
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/dashboard/sessions/${session.id}`}>
                        {session.status === "DRAFT"
                          ? "Monitor"
                          : "Lihat Bukti"}
                      </Link>
                    </Button>
                  )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
