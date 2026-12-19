"use client";

import { CheckCircle, XCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { type UploadState } from "@/hooks/use-file-upload";
import { cn } from "@/lib/utils";

interface UploadProgressProps {
  state: UploadState;
  labelPrefix?: string;
  onRetry?: () => void;
  onCancel?: () => void;
  className?: string;
}

const STATUS_LABEL: Record<UploadState["status"], string> = {
  idle: "",
  compressing: "Mengompresi gambar...",
  uploading: "Mengunggah...",
  confirming: "Menyimpan...",
  done: "Berhasil diunggah",
  error: "Gagal mengunggah",
};

export function UploadProgress({
  state,
  labelPrefix,
  onRetry,
  onCancel,
  className,
}: UploadProgressProps) {
  const { status, progress, error, canRetry } = state;

  if (status === "idle") return null;

  const isActive =
    status === "compressing" || status === "uploading" || status === "confirming";
  const isDone = status === "done";
  const isError = status === "error";

  return (
    <div className={cn("rounded-lg border bg-card p-3 space-y-2 shadow-xs", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm min-w-0">
          {isActive && <Spinner className="size-4 text-primary shrink-0" />}
          {isDone && (
            <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          {isError && (
            <XCircle className="h-4 w-4 text-destructive shrink-0" />
          )}
          <span
            className={cn(
              "font-medium truncate",
              isDone && "text-emerald-700 dark:text-emerald-300",
              isError && "text-destructive"
            )}
          >
            {labelPrefix ? `${labelPrefix} — ` : ""}
            {STATUS_LABEL[status]}
            {status === "uploading" && progress > 0 && ` ${progress}%`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isError && canRetry && onRetry && (
            <Button
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-7 px-2 text-xs"
            >
              <RefreshCw className="h-3 w-3 mr-1" />
              Coba Lagi
            </Button>
          )}
          {isActive && onCancel && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onCancel}
              className="h-7 px-2 text-xs text-muted-foreground"
            >
              Batal
            </Button>
          )}
        </div>
      </div>

      {status === "uploading" && <Progress value={progress} className="h-1.5" />}

      {(status === "compressing" || status === "confirming") && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/3 animate-[slide_1.2s_ease-in-out_infinite] rounded-full bg-primary" />
        </div>
      )}

      {isError && error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
