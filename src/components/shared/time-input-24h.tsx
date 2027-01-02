"use client";

import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

interface TimeInput24hProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export function TimeInput24h({
  id,
  value,
  onChange,
  disabled,
  className,
}: TimeInput24hProps) {
  const [rawHour = "", rawMinute = ""] = value ? value.split(":") : ["", ""];
  const hour = HOURS.includes(rawHour) ? rawHour : "";
  const minute = MINUTES.includes(rawMinute) ? rawMinute : "";

  function handleHourChange(nextHour: string) {
    onChange(`${nextHour}:${minute || "00"}`);
  }

  function handleMinuteChange(nextMinute: string) {
    onChange(`${hour || "08"}:${nextMinute}`);
  }

  return (
    <div id={id} className={cn("inline-flex items-center gap-1", className)}>
      <Select value={hour} onValueChange={handleHourChange} disabled={disabled}>
        <SelectTrigger className="h-9 w-[60px] px-2 font-mono text-xs sm:w-[66px] sm:text-sm">
          <SelectValue placeholder="Jam" />
        </SelectTrigger>
        <SelectContent className="max-h-60">
          {HOURS.map((h) => (
            <SelectItem key={h} value={h} className="font-mono">
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <span className="font-mono text-xs font-bold text-muted-foreground">:</span>

      <Select
        value={minute}
        onValueChange={handleMinuteChange}
        disabled={disabled}
      >
        <SelectTrigger className="h-9 w-[60px] px-2 font-mono text-xs sm:w-[66px] sm:text-sm">
          <SelectValue placeholder="Mnt" />
        </SelectTrigger>
        <SelectContent className="max-h-60">
          {MINUTES.map((m) => (
            <SelectItem key={m} value={m} className="font-mono">
              {m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <span className="text-[11px] font-medium text-muted-foreground">WIB</span>
    </div>
  );
}
