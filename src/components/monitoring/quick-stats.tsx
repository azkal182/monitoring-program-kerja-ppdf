import {
  FileText,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Clock,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface QuickStatsProps {
  stats: {
    totalSchedules: number;
    completed: number;
    completedWithIssue: number;
    notExecuted: number;
    pending: number;
    completionRate: number;
  };
}

interface StatCardProps {
  title: string;
  value: number;
  icon: LucideIcon;
  badgeClass: string;
}

function StatCard({ title, value, icon: Icon, badgeClass }: StatCardProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="mb-1 truncate text-xs font-medium text-muted-foreground">
              {title}
            </p>
            <p className="text-2xl font-bold tracking-tight">{value}</p>
          </div>
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
              badgeClass
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function QuickStats({ stats }: QuickStatsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <StatCard
          title="Total Jadwal"
          value={stats.totalSchedules}
          icon={FileText}
          badgeClass="bg-primary/10 text-primary"
        />
        <StatCard
          title="Selesai"
          value={stats.completed}
          icon={CheckCircle}
          badgeClass="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        />
        <StatCard
          title="Ada Kendala"
          value={stats.completedWithIssue}
          icon={AlertTriangle}
          badgeClass="bg-amber-500/10 text-amber-600 dark:text-amber-400"
        />
        <StatCard
          title="Tidak Terlaksana"
          value={stats.notExecuted}
          icon={XCircle}
          badgeClass="bg-destructive/10 text-destructive"
        />
        <StatCard
          title="Belum Terlaksana"
          value={stats.pending}
          icon={Clock}
          badgeClass="bg-muted text-muted-foreground"
        />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">Tingkat Penyelesaian</p>
            <p className="text-2xl font-bold">{stats.completionRate}%</p>
          </div>
          <Progress value={stats.completionRate} className="h-2" />
          <p className="mt-2 text-xs text-muted-foreground">
            {stats.completed + stats.completedWithIssue} dari{" "}
            {stats.totalSchedules} program terlaksana
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
