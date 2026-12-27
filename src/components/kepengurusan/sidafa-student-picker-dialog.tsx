"use client";

import { useEffect, useState } from "react";
import {
  Search,
  Loader2,
  UserCheck,
  AlertTriangle,
  Check,
  Info,
} from "lucide-react";

import {
  useSidafaStudents,
  type EnrichedSidafaStudent,
} from "@/hooks/use-sidafa";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface SidafaStudentPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  periodId?: string;
  cabinetId?: string;
  showProposalNote?: boolean;
  showReplaceReason?: boolean;
  replaceReasonLabel?: string;
  allowReassignRejected?: boolean;
  mode: "leader_or_head" | "candidate";
  confirmLabel?: string;
  isSubmitting?: boolean;
  onSelect: (payload: {
    student: EnrichedSidafaStudent;
    proposalNote?: string;
    replaceReason?: string;
  }) => Promise<void> | void;
}

const REPLACE_REASON_PRESETS = [
  "Boyong dari pondok",
  "Mengundurkan diri",
  "Mutasi / pergantian tugas",
  "Evaluasi kepengurusan",
];

function SidafaStudentPickerBody({
  onClose,
  title,
  description,
  periodId,
  cabinetId,
  showProposalNote = false,
  showReplaceReason = false,
  replaceReasonLabel = "Alasan Penggantian / Keluar Pengurus Sebelumnya (Opsional)",
  allowReassignRejected = false,
  mode,
  confirmLabel = "Pilih Santri",
  isSubmitting = false,
  onSelect,
}: Omit<SidafaStudentPickerDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedStudent, setSelectedStudent] =
    useState<EnrichedSidafaStudent | null>(null);
  const [proposalNote, setProposalNote] = useState("");
  const [replaceReason, setReplaceReason] = useState("");

  const trimmedInput = searchInput.trim();
  const isTooShort = trimmedInput.length === 1;

  useEffect(() => {
    if (trimmedInput.length === 1) {
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmedInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [trimmedInput]);

  const { data, isLoading, isFetching, isError, error, refetch } =
    useSidafaStudents({
      search: debouncedSearch,
      limit: 20,
      periodId,
      cabinetId,
      enabled: !isTooShort,
    });

  function isStudentBlocked(student: EnrichedSidafaStudent): {
    blocked: boolean;
    reason?: string;
  } {
    const ctx = student.periodContext;
    if (!ctx) return { blocked: false };

    if (ctx.currentRole) {
      return {
        blocked: true,
        reason: `Sudah menjabat sebagai ${ctx.currentRole.label}`,
      };
    }

    if (mode === "candidate" && ctx.alreadyProposedInSelectedCabinet) {
      if (
        allowReassignRejected &&
        ctx.selectedCabinetProposalStatus === "REJECTED"
      ) {
        return { blocked: false };
      }
      return {
        blocked: true,
        reason: "Sudah ada di daftar kandidat kabinet ini",
      };
    }

    return { blocked: false };
  }

  async function handleConfirm() {
    if (!selectedStudent) return;
    await onSelect({
      student: selectedStudent,
      proposalNote: proposalNote.trim() || undefined,
      replaceReason: replaceReason.trim() || undefined,
    });
  }

  const meta = data?.meta;

  return (
    <DialogContent className="flex max-h-[90dvh] flex-col gap-3 overflow-hidden p-4 sm:max-w-2xl sm:gap-4 sm:p-6">
      <DialogHeader className="shrink-0">
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari nama, NIS, atau ID Santri (min. 2 karakter)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
              autoFocus
            />
          </div>
          <Badge
            variant="secondary"
            className="h-9 shrink-0 justify-center px-3 text-xs font-medium"
          >
            Santri Aktif
          </Badge>
        </div>

        <div className="min-h-[160px] max-h-[42dvh] flex-1 overflow-y-auto rounded-md border">
          {isTooShort ? (
            <div className="flex h-48 flex-col items-center justify-center gap-1.5 p-6 text-center text-sm text-muted-foreground">
              <p className="font-medium text-foreground">
                Ketik minimal 2 karakter untuk mencari
              </p>
              <p className="text-xs">
                Atau kosongkan kolom pencarian untuk melihat daftar awal santri
                aktif.
              </p>
            </div>
          ) : isLoading ? (
            <div className="flex h-60 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat data santri...
            </div>
        ) : isError ? (
          <div className="flex h-60 flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Gagal memuat data dari SIDAFA
              </p>
              <p className="text-xs text-muted-foreground">
                {error instanceof Error
                  ? error.message
                  : "Terjadi kesalahan koneksi"}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Coba Lagi
            </Button>
          </div>
        ) : !data?.data?.length ? (
          <div className="flex h-60 flex-col items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Tidak ada santri yang sesuai dengan pencarian.
          </div>
        ) : (
          <div className="divide-y">
            {data.data.map((student) => {
              const { blocked, reason } = isStudentBlocked(student);
              const isSelected = selectedStudent?.idSantri === student.idSantri;
              const otherProposals =
                student.periodContext?.proposedInCabinets.filter(
                  (p) => p.cabinetId !== cabinetId
                ) ?? [];

              return (
                <button
                  key={student.idSantri}
                  type="button"
                  disabled={blocked}
                  onClick={() => setSelectedStudent(student)}
                  className={cn(
                    "flex w-full items-start justify-between gap-3 p-3 text-left transition-colors",
                    blocked
                      ? "cursor-not-allowed bg-muted/40 opacity-65"
                      : "hover:bg-muted/50",
                    isSelected && "bg-primary/10 ring-1 ring-inset ring-primary"
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {student.nama}
                      </span>
                      <Badge variant="outline" className="text-[11px]">
                        NIS: {student.nis}
                      </Badge>
                      {student.status !== "aktif" && (
                        <Badge variant="destructive" className="text-[11px]">
                          Nonaktif
                        </Badge>
                      )}
                      {student.boyong && (
                        <Badge variant="destructive" className="text-[11px]">
                          Boyong
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      ID: {student.idSantri}
                      {student.asramaNama || student.kamarNama
                        ? ` • ${[student.asramaNama, student.kamarNama].filter(Boolean).join(" / ")}`
                        : ""}
                      {student.alamat ? ` • ${student.alamat}` : ""}
                    </p>

                    {blocked && reason && (
                      <p className="flex items-center gap-1 text-xs font-medium text-destructive">
                        <UserCheck className="h-3.5 w-3.5" />
                        {reason}
                      </p>
                    )}

                    {!blocked &&
                      mode === "candidate" &&
                      allowReassignRejected &&
                      student.periodContext?.selectedCabinetProposalStatus ===
                        "REJECTED" && (
                        <p className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                          <Info className="h-3.5 w-3.5 shrink-0" />
                          Pernah keluar / ditolak di kabinet ini (dapat
                          ditetapkan kembali)
                        </p>
                      )}

                    {!blocked &&
                      mode === "candidate" &&
                      otherProposals.length > 0 && (
                        <p className="flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                          <Info className="h-3.5 w-3.5 shrink-0" />
                          Sudah diusulkan di:{" "}
                          {otherProposals.map((p) => p.cabinetName).join(", ")}
                        </p>
                      )}

                    {!blocked &&
                      mode === "leader_or_head" &&
                      (student.periodContext?.proposedInCabinets.length ?? 0) >
                        0 && (
                        <p className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                          <Info className="h-3.5 w-3.5 shrink-0" />
                          Sedang dalam daftar usulan kandidat (akan otomatis
                          ditutup jika ditetapkan sebagai pimpinan)
                        </p>
                      )}
                  </div>

                  {isSelected && (
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {meta && !isTooShort && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Menampilkan {data?.data.length ?? 0} santri aktif
            {debouncedSearch ? ` untuk "${debouncedSearch}"` : ""}
            {isFetching && !isLoading ? " • Memperbarui..." : ""}
          </span>
          <span>Ketik nama/NIS untuk hasil lebih spesifik</span>
        </div>
      )}

      {(showReplaceReason || showProposalNote) && selectedStudent && (
        <div className="shrink-0 space-y-3 border-t pt-3">
          {showReplaceReason && (
            <div className="space-y-2">
              <Label htmlFor="replace-reason" className="text-sm">
                {replaceReasonLabel}
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {REPLACE_REASON_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    size="sm"
                    variant={replaceReason === preset ? "default" : "outline"}
                    className="h-7 text-xs"
                    onClick={() => setReplaceReason(preset)}
                  >
                    {preset}
                  </Button>
                ))}
              </div>
              <Input
                id="replace-reason"
                placeholder="Kosongkan untuk default: Digantikan oleh santri baru..."
                value={replaceReason}
                onChange={(e) => setReplaceReason(e.target.value)}
              />
            </div>
          )}

          {showProposalNote && (
            <div className="space-y-1.5">
              <Label htmlFor="proposal-note" className="text-sm">
                Catatan / Alasan Pengajuan (Opsional)
              </Label>
              <Textarea
                id="proposal-note"
                rows={2}
                placeholder="Contoh: Berpengalaman di bagian keamanan, direkomendasikan koordinator..."
                value={proposalNote}
                onChange={(e) => setProposalNote(e.target.value)}
              />
            </div>
          )}
        </div>
      )}
      </div>

      <DialogFooter className="shrink-0 gap-2 border-t pt-3">
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button
          type="button"
          disabled={!selectedStudent || isSubmitting}
          onClick={handleConfirm}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Menyimpan...
            </>
          ) : (
            confirmLabel
          )}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

export function SidafaStudentPickerDialog(
  props: SidafaStudentPickerDialogProps
) {
  const { open, onOpenChange, ...rest } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <SidafaStudentPickerBody
          {...rest}
          onClose={() => onOpenChange(false)}
        />
      ) : null}
    </Dialog>
  );
}
