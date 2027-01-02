"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";
import {
  ArrowLeft,
  Camera,
  Clock,
  CheckCircle,
  AlertTriangle,
  Send,
  Image as ImageIcon,
  Images,
  X,
  FileText,
  Download,
  Trash2,
  UploadCloud,
  Laptop,
} from "lucide-react";

import { useSession, useSubmitSession } from "@/hooks/use-sessions";
import { useFileUpload } from "@/hooks/use-file-upload";
import { useConfirmation } from "@/contexts/confirmation-context";
import type { RequirementType } from "@/hooks/use-programs";
import { formatTime } from "@/lib/utils";
import { formatBytes } from "@/lib/uploads";
import { DOCUMENT_ACCEPT } from "@/lib/document-file-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { PhotoCaptureDialog } from "@/components/field/photo-capture";
import { UploadProgress } from "@/components/field/upload-progress";
import { StructuredReportPanel } from "@/components/field/structured-report-panel";
import { EmptyState, LoadingState } from "@/components/dashboard/page-state";

interface StagedPhotoItem {
  id: string;
  file: File;
  previewUrl: string;
  caption: string;
}

function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, data] = dataUrl.split(",");
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch?.[1] ?? "image/jpeg";
  const binary = atob(data);
  const array = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    array[i] = binary.charCodeAt(i);
  }
  return new File([array], filename, { type: mime });
}

const submitSchema = z.object({
  status: z.enum(["COMPLETED", "PARTIAL", "COMPLETED_WITH_ISSUE", "NOT_EXECUTED"]),
  issueNote: z.string().optional(),
});

type SubmitInput = z.infer<typeof submitSchema>;

export default function SessionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.id as string;

  const { data: session, isLoading, refetch } = useSession(sessionId);
  const submitMutation = useSubmitSession();
  const { confirm } = useConfirmation();

  const [submitDrawerOpen, setSubmitDrawerOpen] = useState(false);
  const [photoCaptureOpen, setPhotoCaptureOpen] = useState(false);
  const [hasIssue, setHasIssue] = useState(false);
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null);
  const [deletingDocumentId, setDeletingDocumentId] = useState<string | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<File | null>(null);
  const [documentName, setDocumentName] = useState("");
  const [stagedPhotos, setStagedPhotos] = useState<StagedPhotoItem[]>([]);
  const [stagingDrawerOpen, setStagingDrawerOpen] = useState(false);
  const [batchProgressLabel, setBatchProgressLabel] = useState<string | undefined>();
  const [isBatchUploading, setIsBatchUploading] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    caption?: string | null;
  } | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const photoUpload = useFileUpload({ sessionId, type: "photo" });
  const docUpload = useFileUpload({ sessionId, type: "document" });

  const form = useForm<SubmitInput>({
    resolver: zodResolver(submitSchema),
    defaultValues: { status: "COMPLETED", issueNote: "" },
  });

  useEffect(() => {
    return () => {
      stagedPhotos.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, [stagedPhotos]);

  function stageFiles(files: FileList | null) {
    if (!files || files.length === 0) return;

    const nextItems: StagedPhotoItem[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) {
        toast.error(`File "${file.name}" bukan gambar`);
        continue;
      }
      nextItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        caption: "",
      });
    }

    if (nextItems.length > 0) {
      setStagedPhotos((prev) => [...prev, ...nextItems]);
      setStagingDrawerOpen(true);
    }
  }

  function clearStagedPhotos() {
    setStagedPhotos((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  }

  function removeStagedPhoto(id: string) {
    setStagedPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((p) => p.id !== id);
      if (next.length === 0) {
        setStagingDrawerOpen(false);
      }
      return next;
    });
  }

  async function handleConfirmStagedUpload() {
    if (stagedPhotos.length === 0) return;

    const queue = [...stagedPhotos];
    setStagingDrawerOpen(false);
    clearStagedPhotos();
    setIsBatchUploading(true);

    let successCount = 0;
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      setBatchProgressLabel(
        queue.length > 1 ? `Foto ${i + 1}/${queue.length}` : undefined
      );

      const ok = await photoUpload.uploadPhoto({
        file: item.file,
        caption: item.caption.trim() || undefined,
        onSuccess: async () => {
          successCount += 1;
          await refetch();
        },
      });

      if (!ok) {
        // Re-stage remaining failed/pending photos if user wants to inspect or retry
        break;
      }
    }

    setBatchProgressLabel(undefined);
    setIsBatchUploading(false);

    if (successCount > 0) {
      toast.success(
        successCount === 1
          ? "Foto berhasil diupload"
          : `${successCount} foto berhasil diupload`
      );
      setTimeout(() => photoUpload.reset(), 1500);
    }
  }

  async function handleWebcamCapture(imageData: string, caption: string) {
    const file = dataUrlToFile(imageData, `photo-${Date.now()}.jpg`);

    const ok = await photoUpload.uploadPhoto({
      file,
      caption,
      onSuccess: async () => {
        toast.success("Foto berhasil diupload");
        await refetch();
        setTimeout(() => photoUpload.reset(), 1500);
      },
    });
    return ok ? undefined : undefined;
  }

  async function handleDeletePhoto(photoId: string) {
    const confirmed = await confirm({
      title: "Hapus foto ini?",
      description: "Foto bukti yang dihapus tidak dapat dipulihkan.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;

    setDeletingPhotoId(photoId);
    try {
      const res = await fetch(
        `/api/sessions/${sessionId}/photos?photoId=${photoId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Gagal menghapus foto");
      }
      toast.success("Foto berhasil dihapus");
      await refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal hapus foto");
    } finally {
      setDeletingPhotoId(null);
    }
  }

  async function handleDocumentUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedDocument) {
      toast.error("Pilih dokumen terlebih dahulu");
      return;
    }

    await docUpload.uploadDocument({
      file: selectedDocument,
      displayName: documentName.trim() || selectedDocument.name,
      onSuccess: async () => {
        toast.success("Dokumen berhasil diupload");
        setSelectedDocument(null);
        setDocumentName("");
        if (docInputRef.current) {
          docInputRef.current.value = "";
        }
        await refetch();
        setTimeout(() => docUpload.reset(), 1500);
      },
    });
  }

  async function handleDeleteDocument(documentId: string, filename: string) {
    const confirmed = await confirm({
      title: `Hapus dokumen "${filename}"?`,
      description: "Dokumen bukti yang dihapus harus diupload ulang jika diperlukan.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!confirmed) return;

    setDeletingDocumentId(documentId);
    try {
      const res = await fetch(
        `/api/sessions/${sessionId}/documents?documentId=${documentId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Gagal menghapus dokumen");
      }
      toast.success("Dokumen berhasil dihapus");
      await refetch();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal hapus dokumen"
      );
    } finally {
      setDeletingDocumentId(null);
    }
  }

  async function onSubmit(data: SubmitInput) {
    try {
      if (data.status === "COMPLETED_WITH_ISSUE" && !data.issueNote?.trim()) {
        toast.error("Catatan kendala wajib diisi");
        return;
      }
      await submitMutation.mutateAsync({
        id: sessionId,
        status: data.status,
        issueNote:
          data.status === "COMPLETED_WITH_ISSUE" ? data.issueNote : undefined,
      });
      toast.success("Sesi berhasil disubmit!");
      setSubmitDrawerOpen(false);
      await refetch();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal submit sesi"
      );
    }
  }

  function handleOpenSubmit(withIssue: boolean) {
    setHasIssue(withIssue);
    form.setValue("status", withIssue ? "COMPLETED_WITH_ISSUE" : "COMPLETED");
    setSubmitDrawerOpen(true);
  }

  if (isLoading) {
    return <LoadingState label="Memuat detail sesi..." />;
  }

  if (!session) {
    return (
      <EmptyState
        title="Sesi tidak ditemukan"
        description="Data sesi mungkin sudah dihapus atau ID tidak valid."
        action={
          <Button variant="outline" onClick={() => router.push("/field/today")}>
            Kembali ke Jadwal
          </Button>
        }
      />
    );
  }

  const isSubmitted =
    session.status !== "DRAFT" && session.status !== "INCOMPLETE";
  const program = session.schedule.program;
  const reportingMethod = program.reportingMethod ?? "DOCUMENTATION";
  const timingMode = program.timingMode ?? "DEADLINE_TIME";
  const requireLiveCamera = Boolean(program.requireLiveCamera);
  const requirementType = program.requirementType as RequirementType;
  const minUploads =
    reportingMethod === "DOCUMENTATION"
      ? program.minUploads
      : requireLiveCamera
        ? 1
        : 0;
  const photoCount = session.photos.length;
  const documentCount = session.documents.length;
  const proofCount =
    requireLiveCamera || requirementType === "PHOTO"
      ? photoCount
      : documentCount;
  const proofPercent =
    minUploads > 0
      ? Math.min(100, Math.round((proofCount / minUploads) * 100))
      : 100;
  const remainingNeeded = Math.max(0, minUploads - proofCount);
  const canSubmit = !isSubmitted && proofCount >= minUploads;

  const isPhotoUploading =
    isBatchUploading ||
    ["compressing", "uploading", "confirming"].includes(photoUpload.state.status);
  const isDocUploading = ["uploading", "confirming"].includes(
    docUpload.state.status
  );

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/field/today">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Jadwal Hari Ini
          </Link>
        </Button>
        <Badge
          variant={
            session.status === "COMPLETED"
              ? "default"
              : session.status === "COMPLETED_WITH_ISSUE"
              ? "secondary"
              : session.status === "NOT_EXECUTED"
              ? "destructive"
              : "outline"
          }
        >
          {session.status === "DRAFT"
            ? "Draft"
            : session.status === "INCOMPLETE"
            ? "Belum Lengkap"
            : session.status === "PARTIAL"
            ? "Tercapai Sebagian"
            : session.status === "COMPLETED"
            ? "Selesai"
            : session.status === "COMPLETED_WITH_ISSUE"
            ? "Selesai (Kendala)"
            : "Tidak Terlaksana"}
        </Badge>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg leading-snug">
            {session.schedule.program.name}
          </CardTitle>
          <CardDescription>
            {session.schedule.program.division.name} • Jadwal{" "}
            {session.schedule.program.scheduleTime || "--:--"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              Mulai: {formatTime(session.startedAt)}
              {session.submittedAt &&
                ` • Selesai: ${formatTime(session.submittedAt)}`}
            </span>
          </div>

          {!isSubmitted && (
            <div className="space-y-1.5 rounded-lg bg-muted/50 p-3">
              <div className="flex items-center justify-between text-xs font-medium">
                <span>Syarat Bukti Minimal</span>
                <span className="tabular-nums">
                  {proofCount}/{minUploads}{" "}
                  {requirementType === "PHOTO" ? "foto" : "dokumen"}
                </span>
              </div>
              <Progress value={proofPercent} className="h-2" />
            </div>
          )}

          {session.issueNote && (
            <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 p-3 text-orange-800 dark:text-orange-300">
              <p className="text-xs font-semibold mb-1">Catatan Kendala</p>
              <p className="text-sm">{session.issueNote}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <StructuredReportPanel
        key={`${session.id}-${session.status}`}
        session={session}
        isEditable={!isSubmitted}
      />

      {(requirementType === "PHOTO" || requireLiveCamera) && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Foto Bukti</CardTitle>
                <CardDescription>
                  Ketuk foto untuk memperbesar pratinjau
                </CardDescription>
              </div>
              <Badge variant={photoCount >= minUploads ? "default" : "secondary"}>
                {photoCount}/{minUploads}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {session.photos.length === 0 ? (
              <EmptyState
                icon={ImageIcon}
                title="Belum ada foto bukti"
                description={
                  !isSubmitted
                    ? `Upload minimal ${minUploads} foto untuk dapat submit.`
                    : "Tidak ada foto yang dilampirkan."
                }
              />
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {session.photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="relative aspect-square rounded-lg overflow-hidden border bg-muted"
                  >
                    {photo.purgedAt ? (
                      <div className="flex flex-col items-center justify-center w-full h-full bg-muted text-muted-foreground p-2 text-center">
                        <Trash2 className="h-6 w-6 mb-1 opacity-50" />
                        <p className="text-xs leading-tight">
                          File dihapus otomatis
                        </p>
                        <p className="text-xs opacity-60">(&gt; 30 hari)</p>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              url: photo.url,
                              caption: photo.caption,
                            })
                          }
                          className="h-full w-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.url}
                            alt={photo.caption || "Foto bukti"}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        {!isSubmitted && (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="destructive"
                            onClick={() => handleDeletePhoto(photo.id)}
                            disabled={deletingPhotoId === photo.id}
                            aria-label="Hapus foto"
                            className="absolute top-1.5 right-1.5 h-7 w-7 shadow-md"
                          >
                            {deletingPhotoId === photo.id ? (
                              <Spinner className="size-3" />
                            ) : (
                              <X className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        )}
                        {photo.caption && (
                          <div className="pointer-events-none absolute bottom-0 left-0 right-0 bg-black/65 text-white text-xs px-2 py-1 line-clamp-1">
                            {photo.caption}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            {photoUpload.state.status !== "idle" && (
              <UploadProgress
                state={photoUpload.state}
                labelPrefix={batchProgressLabel}
                onRetry={photoUpload.retry}
                onCancel={photoUpload.cancel}
              />
            )}

            {!isSubmitted && (
              <div className="space-y-2">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    stageFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    stageFiles(e.target.files);
                    e.target.value = "";
                  }}
                />

                <div className={requireLiveCamera ? "grid grid-cols-1 gap-2" : "grid grid-cols-2 gap-2"}>
                  <Button
                    type="button"
                    size="lg"
                    className="h-12"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isPhotoUploading}
                  >
                    <Camera className="mr-2 h-4 w-4" />
                    {requireLiveCamera ? "Ambil Foto Kamera Langsung" : "Kamera"}
                  </Button>
                  {!requireLiveCamera && (
                    <Button
                      type="button"
                      size="lg"
                      variant="outline"
                      className="h-12"
                      onClick={() => galleryInputRef.current?.click()}
                      disabled={isPhotoUploading}
                    >
                      <Images className="mr-2 h-4 w-4" />
                      Galeri
                    </Button>
                  )}
                </div>
                {requireLiveCamera && (
                  <p className="text-center text-xs text-teal-700 dark:text-teal-300">
                    Mode Wajib Kamera Langsung aktif (unggah dari galeri dinonaktifkan).
                  </p>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full text-xs text-muted-foreground"
                  onClick={() => setPhotoCaptureOpen(true)}
                  disabled={isPhotoUploading}
                >
                  <Laptop className="mr-1.5 h-3.5 w-3.5" />
                  Gunakan Kamera Web / Webcam
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {requirementType === "DOCUMENT" && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Dokumen Bukti</CardTitle>
                <CardDescription>
                  PDF, Word, Excel, PowerPoint, atau gambar
                </CardDescription>
              </div>
              <Badge
                variant={documentCount >= minUploads ? "default" : "secondary"}
              >
                {documentCount}/{minUploads}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {session.documents.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="Belum ada dokumen bukti"
                description={
                  !isSubmitted
                    ? `Upload minimal ${minUploads} dokumen untuk dapat submit.`
                    : "Tidak ada dokumen yang dilampirkan."
                }
              />
            ) : (
              <div className="space-y-2">
                {session.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between rounded-lg border p-3 text-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                      <span className="font-medium truncate">{doc.filename}</span>
                      {doc.purgedAt && (
                        <span className="text-xs text-muted-foreground italic shrink-0">
                          (dihapus otomatis)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!doc.purgedAt && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          asChild
                          aria-label={`Unduh ${doc.filename}`}
                        >
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        </Button>
                      )}
                      {doc.purgedAt && (
                        <Trash2 className="h-4 w-4 text-muted-foreground opacity-50" />
                      )}
                      {!isSubmitted && !doc.purgedAt && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            handleDeleteDocument(doc.id, doc.filename)
                          }
                          disabled={deletingDocumentId === doc.id}
                          aria-label={`Hapus ${doc.filename}`}
                        >
                          {deletingDocumentId === doc.id ? (
                            <Spinner className="size-4" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {docUpload.state.status !== "idle" && (
              <UploadProgress
                state={docUpload.state}
                onRetry={docUpload.retry}
                onCancel={docUpload.cancel}
              />
            )}

            {!isSubmitted && (
              <form onSubmit={handleDocumentUpload} className="space-y-3">
                <input
                  ref={docInputRef}
                  id="field-doc-input"
                  type="file"
                  accept={DOCUMENT_ACCEPT}
                  disabled={isDocUploading}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setSelectedDocument(file);
                    setDocumentName(file?.name ?? "");
                  }}
                />

                <label
                  htmlFor="field-doc-input"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/25 bg-muted/20 px-4 py-6 text-center transition hover:bg-muted/40"
                >
                  <UploadCloud className="mb-2 h-7 w-7 text-muted-foreground" />
                  {selectedDocument ? (
                    <div className="space-y-1 max-w-full">
                      <p className="text-sm font-medium truncate">
                        {selectedDocument.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatBytes(selectedDocument.size)} • Ketuk untuk ganti
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        Ketuk untuk pilih dokumen
                      </p>
                      <p className="text-xs text-muted-foreground">
                        PDF, DOC, XLS, PPT, atau gambar
                      </p>
                    </div>
                  )}
                </label>

                {selectedDocument && (
                  <Input
                    placeholder="Nama tampilan dokumen (opsional)"
                    value={documentName}
                    disabled={isDocUploading}
                    onChange={(e) => setDocumentName(e.target.value)}
                  />
                )}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full h-11"
                  disabled={!selectedDocument || isDocUploading}
                >
                  {isDocUploading ? (
                    <>
                      <Spinner className="mr-2 size-4" />
                      Mengunggah...
                    </>
                  ) : (
                    <>
                      <UploadCloud className="mr-2 h-4 w-4" />
                      Upload Dokumen
                    </>
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {!isSubmitted && (
        <div className="sticky bottom-3 z-30 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur-md space-y-2">
          {!canSubmit && (
            <p className="text-xs text-center text-muted-foreground">
              Upload {remainingNeeded}{" "}
              {requirementType === "PHOTO" ? "foto" : "dokumen"} lagi untuk
              dapat mengirim laporan
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="lg"
              className="h-11"
              onClick={() => handleOpenSubmit(false)}
              disabled={!canSubmit || isPhotoUploading || isDocUploading}
            >
              <CheckCircle className="mr-1.5 h-4 w-4" />
              {timingMode === "SINGLE_CHECKIN" ? "Kirim Check-in" : "Terlaksana"}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-11"
              onClick={() => handleOpenSubmit(true)}
              disabled={!canSubmit || isPhotoUploading || isDocUploading}
            >
              <AlertTriangle className="mr-1.5 h-4 w-4" />
              Ada Kendala
            </Button>
          </div>
        </div>
      )}

      {requirementType === "PHOTO" && (
        <>
          <PhotoCaptureDialog
            open={photoCaptureOpen}
            onOpenChange={setPhotoCaptureOpen}
            onCapture={handleWebcamCapture}
          />

          <Drawer
            open={stagingDrawerOpen}
            onOpenChange={(open) => {
              setStagingDrawerOpen(open);
              if (!open && stagedPhotos.length > 0 && !isBatchUploading) {
                clearStagedPhotos();
              }
            }}
          >
            <DrawerContent className="max-h-[85vh]">
              <DrawerHeader>
                <DrawerTitle>
                  Siap Upload ({stagedPhotos.length} Foto)
                </DrawerTitle>
                <DrawerDescription>
                  Tambahkan keterangan opsional sebelum mengunggah foto bukti.
                </DrawerDescription>
              </DrawerHeader>

              <div className="overflow-y-auto px-4 space-y-3 max-h-[50vh]">
                {stagedPhotos.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex gap-3 rounded-lg border p-2.5 items-start"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={`Pratinjau ${idx + 1}`}
                      className="h-16 w-16 shrink-0 rounded-md object-cover bg-muted"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="text-xs text-muted-foreground truncate">
                        {item.file.name} ({formatBytes(item.file.size)})
                      </p>
                      <Input
                        placeholder="Keterangan foto (opsional)"
                        value={item.caption}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStagedPhotos((prev) =>
                            prev.map((p) =>
                              p.id === item.id ? { ...p, caption: val } : p
                            )
                          );
                        }}
                        className="h-8 text-sm"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => removeStagedPhoto(item.id)}
                      aria-label="Hapus dari antrean"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>

              <DrawerFooter>
                <Button
                  size="lg"
                  className="w-full h-11"
                  onClick={handleConfirmStagedUpload}
                >
                  <UploadCloud className="mr-2 h-4 w-4" />
                  Upload {stagedPhotos.length} Foto
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    clearStagedPhotos();
                    setStagingDrawerOpen(false);
                  }}
                >
                  Batal
                </Button>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>

          <Dialog
            open={Boolean(previewPhoto)}
            onOpenChange={(open) => !open && setPreviewPhoto(null)}
          >
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Pratinjau Foto</DialogTitle>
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
        </>
      )}

      <Drawer open={submitDrawerOpen} onOpenChange={setSubmitDrawerOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>
              {hasIssue ? "Submit dengan Kendala" : "Konfirmasi Submit Laporan"}
            </DrawerTitle>
            <DrawerDescription>
              {hasIssue
                ? "Tuliskan kendala yang dihadapi saat pelaksanaan program."
                : "Pastikan semua bukti sudah lengkap sebelum mengirim laporan."}
            </DrawerDescription>
          </DrawerHeader>

          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="px-4 space-y-4"
            >
              {hasIssue && (
                <FormField
                  control={form.control}
                  name="issueNote"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Catatan Kendala</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Jelaskan kendala yang terjadi..."
                          rows={4}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
              <DrawerFooter className="px-0 pb-6">
                <Button
                  type="submit"
                  size="lg"
                  className="w-full h-11"
                  disabled={submitMutation.isPending}
                >
                  {submitMutation.isPending ? (
                    <>
                      <Spinner className="mr-2 size-4" />
                      Mengirim...
                    </>
                  ) : (
                    <>
                      <Send className="mr-2 h-4 w-4" />
                      Kirim Laporan
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSubmitDrawerOpen(false)}
                >
                  Batal
                </Button>
              </DrawerFooter>
            </form>
          </Form>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
