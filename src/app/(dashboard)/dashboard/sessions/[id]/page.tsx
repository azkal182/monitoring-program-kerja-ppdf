"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  FileText,
  Clock,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Download,
  Camera,
} from "lucide-react";
import { useSession as useSessionDetail } from "@/hooks/use-sessions";
import { formatDate, formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageContent } from "@/components/dashboard/page-content";
import { EmptyState, LoadingState } from "@/components/dashboard/page-state";

function getStatusBadge(status: string) {
  switch (status) {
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
      return <Badge variant="destructive">Tidak Terlaksana</Badge>;
    case "DRAFT":
      return (
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
        >
          Sedang berjalan
        </Badge>
      );
    default:
      return <Badge variant="outline">Unknown</Badge>;
  }
}

function renderStatusIcon(status: string) {
  switch (status) {
    case "COMPLETED":
      return <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    case "COMPLETED_WITH_ISSUE":
      return <AlertTriangle className="h-4 w-4 text-orange-600 dark:text-orange-400" />;
    case "NOT_EXECUTED":
      return <XCircle className="h-4 w-4 text-destructive" />;
    default:
      return <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
  }
}

export default function SessionDetailPage() {
  const params = useParams();
  const sessionId = params.id as string;
  const { data: session, isLoading } = useSessionDetail(sessionId);
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    caption?: string | null;
  } | null>(null);

  if (isLoading) {
    return <LoadingState label="Memuat detail sesi..." />;
  }

  if (!session) {
    return (
      <PageContent title="Detail Sesi">
        <EmptyState title="Sesi tidak ditemukan" />
      </PageContent>
    );
  }

  const requirementType = session.schedule.program.requirementType;
  const hasEvidence =
    requirementType === "PHOTO"
      ? session.photos.length > 0
      : session.documents.length > 0;

  return (
    <PageContent
      title={session.schedule.program.name}
      description={session.schedule.program.division.name}
      actions={
        <Button variant="outline" size="sm" asChild className="w-full sm:w-auto">
          <Link href="/dashboard/schedules">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali
          </Link>
        </Button>
      }
    >
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="text-lg">Ringkasan Sesi</CardTitle>
              <CardDescription>
                {formatDate(session.schedule.date)} •{" "}
                {session.schedule.program.scheduleTime || "--:--"}
              </CardDescription>
            </div>
            {getStatusBadge(session.status)}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            {renderStatusIcon(session.status)}
            <span>Status: {session.status}</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>
              Mulai: {formatDateTime(session.startedAt)}
              {session.submittedAt &&
                ` • Selesai: ${formatDateTime(session.submittedAt)}`}
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Petugas:</span>
            <span className="font-medium text-foreground">
              {session.user?.name || "-"}
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Kebutuhan:</span>
            <span className="font-medium text-foreground">
              {session.schedule.program.minUploads}{" "}
              {requirementType === "PHOTO" ? "foto" : "dokumen"}
            </span>
          </div>
          {session.issueNote && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
              <p className="text-xs font-semibold">Catatan Kendala</p>
              <p className="text-sm">{session.issueNote}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Bukti Pelaksanaan</CardTitle>
          <CardDescription>
            {requirementType === "PHOTO" ? "Foto" : "Dokumen"} yang diunggah
            oleh petugas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!hasEvidence ? (
            <EmptyState
              icon={requirementType === "PHOTO" ? Camera : FileText}
              title="Belum ada bukti yang diunggah"
              description="Petugas belum mengunggah foto atau dokumen pada sesi ini."
            />
          ) : requirementType === "PHOTO" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {session.photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() =>
                    setPreviewPhoto({ url: photo.url, caption: photo.caption })
                  }
                  className="overflow-hidden rounded-lg border text-left transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={photo.caption || "Foto bukti"}
                    className="h-48 w-full object-cover"
                  />
                  {photo.caption && (
                    <div className="border-t px-3 py-2 text-xs text-muted-foreground">
                      {photo.caption}
                    </div>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {session.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between rounded-md border p-3 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="font-medium truncate">{doc.filename}</span>
                  </div>
                  <Button variant="ghost" size="icon" asChild>
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Unduh ${doc.filename}`}
                    >
                      <Download className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(previewPhoto)}
        onOpenChange={(open) => !open && setPreviewPhoto(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Pratinjau Foto Bukti</DialogTitle>
          </DialogHeader>
          {previewPhoto && (
            <div className="space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPhoto.url}
                alt={previewPhoto.caption || "Foto bukti"}
                className="max-h-[70vh] w-full rounded-lg object-contain bg-muted"
              />
              {previewPhoto.caption && (
                <p className="text-sm text-muted-foreground">
                  {previewPhoto.caption}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageContent>
  );
}
