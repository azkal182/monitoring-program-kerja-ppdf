"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

interface DailyTrendPoint {
  date: string;
  completed: number;
  completedWithIssue: number;
  notExecuted: number;
  pending: number;
}

const chartConfig = {
  completed: {
    label: "Selesai",
    color: "hsl(152 69% 38%)",
  },
  completedWithIssue: {
    label: "Kendala",
    color: "hsl(32 95% 44%)",
  },
  notExecuted: {
    label: "Tidak Terlaksana",
    color: "hsl(0 84% 60%)",
  },
  pending: {
    label: "Menunggu",
    color: "hsl(215 16% 62%)",
  },
} satisfies ChartConfig;

export function MonthlyTrendChart({ data }: { data: DailyTrendPoint[] }) {
  const formatted = data.map((point) => ({
    ...point,
    day: point.date.slice(8, 10),
  }));

  if (formatted.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tren Harian Pelaksanaan</CardTitle>
        <CardDescription>
          Distribusi status program kerja per tanggal dalam bulan berjalan
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="h-[260px] w-full">
          <BarChart data={formatted} accessibilityLayer>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="day"
              tickLine={false}
              tickMargin={8}
              axisLine={false}
            />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar
              dataKey="completed"
              stackId="status"
              fill="var(--color-completed)"
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="completedWithIssue"
              stackId="status"
              fill="var(--color-completedWithIssue)"
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="notExecuted"
              stackId="status"
              fill="var(--color-notExecuted)"
              radius={[0, 0, 0, 0]}
            />
            <Bar
              dataKey="pending"
              stackId="status"
              fill="var(--color-pending)"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
