"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Loader2, CheckCircle2 } from "lucide-react";
import type {
  ProgramRequirementType,
  ReportingMethod,
  TimingMode,
} from "@/generated/prisma/enums";
import { useReviewRpkProgram, type RpkProgramItem } from "@/hooks/use-rpk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const REPORTING_METHOD_OPTIONS: Array<{
  value: ReportingMethod;
  label: string;
  desc: string;
}> = [
  {
    value: "CHECKLIST",
    label: "Checklist / Log Rutin",
    desc: "Centang poin mekanisme + temuan (cocok untuk piket, jaga pelayanan, pengobrakan, cek rutin)",
  },
  {
    value: "METRIC",
    label: "Target Angka (Kuantitatif)",
    desc: "Input angka realisasi dibanding target RPK (misal 4 video/bulan, jumlah layanan)",
  },
  {
    value: "PROGRESS",
    label: "Progres / Milestone (%)",
    desc: "Update persentase progres 0–100% + keterangan (cocok untuk proyek, riset, media)",
  },
  {
    value: "DOCUMENTATION",
    label: "Dokumentasi / Berita Acara",
    desc: "Ringkasan pelaksanaan + lampiran foto/dokumen (cocok untuk acara, rapat, pelatihan)",
  },
];

const TIMING_MODE_OPTIONS: Array<{
  value: TimingMode;
  label: string;
  desc: string;
}> = [
  {
    value: "SINGLE_CHECKIN",
    label: "1x Lapor / Check-in (Tanpa Klik Selesai)",
    desc: "Cocok untuk Jaga Pelayanan / Piket. Telat dihitung dari jam lapor (+ toleransi).",
  },
  {
    value: "START_FINISH_AUTO",
    label: "Mulai Sesi + Auto-Save & Auto-Close",
    desc: "Cocok untuk Pengobrakan multi-area. Telat dihitung dari jam Mulai; lupa klik Selesai otomatis ditutup.",
  },
  {
    value: "DEADLINE_TIME",
    label: "Batas Jam (Deadline Jam)",
    desc: "Laporan 1x kirim sebelum jam batas (+ toleransi).",
  },
  {
    value: "DEADLINE_DATE",
    label: "Batas Tanggal Saja (Tanpa Jam)",
    desc: "Cocok untuk riset/pengumpulan berkas. Batas otomatis 23:59 WIB tanggal target.",
  },
  {
    value: "FLEXIBLE",
    label: "Fleksibel / Insidental",
    desc: "Tanpa perhitungan telat jadwal (diisi saat kegiatan berlangsung).",
  },
];

interface RpkApproveDialogProps {
  program: RpkProgramItem | null;
  onOpenChange: (open: boolean) => void;
}

export function RpkApproveDialog({
  program,
  onOpenChange,
}: RpkApproveDialogProps) {
  return (
    <Dialog open={Boolean(program)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tetapkan Model Laporan &amp; Setujui RPK</DialogTitle>
          <DialogDescription>
            {program ? `${program.name} (${program.division.name})` : ""} —
            Keputusan rapat Ketua/Admin atas metode pelaporan, toleransi telat,
            dan aturan bukti.
          </DialogDescription>
        </DialogHeader>

        {program && (
          <RpkApproveForm
            key={program.id}
            program={program}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RpkApproveForm({
  program,
  onClose,
}: {
  program: RpkProgramItem;
  onClose: () => void;
}) {
  const reviewMutation = useReviewRpkProgram();

  const defaultTiming: TimingMode = program.reportingConfigured
    ? program.timingMode
    : program.scheduleType === "INCIDENTAL"
      ? "FLEXIBLE"
      : program.scheduleTime ||
          (Array.isArray(program.scheduleSlots) &&
            program.scheduleSlots.length > 0)
        ? "SINGLE_CHECKIN"
        : "DEADLINE_DATE";

  const [reportingMethod, setReportingMethod] = useState<ReportingMethod>(
    program.reportingConfigured ? program.reportingMethod : "CHECKLIST"
  );
  const [timingMode, setTimingMode] = useState<TimingMode>(defaultTiming);
  const [graceMinutes, setGraceMinutes] = useState(
    String(program.graceMinutes ?? 5)
  );
  const [sessionDurationMinutes, setSessionDurationMinutes] = useState(
    String(program.sessionDurationMinutes ?? 120)
  );
  const [requireLiveCamera, setRequireLiveCamera] = useState(
    Boolean(program.requireLiveCamera)
  );
  const [checklistItems, setChecklistItems] = useState<string[]>(
    Array.isArray(program.checklistItems) && program.checklistItems.length > 0
      ? program.checklistItems
      : [""]
  );
  const [targetMetricValue, setTargetMetricValue] = useState(
    program.targetMetricValue != null ? String(program.targetMetricValue) : ""
  );
  const [targetMetricUnit, setTargetMetricUnit] = useState(
    program.targetMetricUnit ?? ""
  );
  const [requirementType, setRequirementType] =
    useState<ProgramRequirementType>(program.requirementType ?? "PHOTO");
  const [minUploads, setMinUploads] = useState(
    String(program.minUploads > 0 ? program.minUploads : 1)
  );
  const [reviewNote, setReviewNote] = useState(program.rpkReviewNote ?? "");

  const isClockMode =
    timingMode === "SINGLE_CHECKIN" ||
    timingMode === "START_FINISH_AUTO" ||
    timingMode === "DEADLINE_TIME";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedChecklist = checklistItems
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await reviewMutation.mutateAsync({
        id: program.id,
        status: "APPROVED",
        reviewNote: reviewNote.trim() || null,
        reportingMethod,
        timingMode,
        graceMinutes: Math.max(0, Number(graceMinutes) || 0),
        sessionDurationMinutes:
          timingMode === "START_FINISH_AUTO"
            ? Number(sessionDurationMinutes) || 120
            : null,
        requireLiveCamera,
        checklistItems:
          reportingMethod === "CHECKLIST" ? cleanedChecklist : null,
        targetMetricValue:
          reportingMethod === "METRIC" && targetMetricValue
            ? Number(targetMetricValue)
            : null,
        targetMetricUnit:
          reportingMethod === "METRIC" ? targetMetricUnit.trim() : null,
        requirementType,
        minUploads:
          reportingMethod === "DOCUMENTATION"
            ? Math.max(1, Number(minUploads) || 1)
            : requireLiveCamera
              ? 1
              : 0,
      });
      toast.success(
        `"${program.name}" disetujui & model pelaporan ditetapkan`
      );
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyetujui program"
      );
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* 1. Metode Pelaporan */}
      <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
        <p className="text-sm font-semibold">1. Metode Pelaporan</p>
        <Select
          value={reportingMethod}
          onValueChange={(v) => setReportingMethod(v as ReportingMethod)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REPORTING_METHOD_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {
            REPORTING_METHOD_OPTIONS.find((o) => o.value === reportingMethod)
              ?.desc
          }
        </p>

        {reportingMethod === "CHECKLIST" && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Poin Checklist Evaluasi *</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                onClick={() => setChecklistItems((prev) => [...prev, ""])}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Tambah Poin
              </Button>
            </div>
            <div className="space-y-2">
              {checklistItems.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    value={item}
                    placeholder={`Poin checklist #${idx + 1} (misal: Petugas hadir tepat waktu)`}
                    onChange={(e) => {
                      const next = [...checklistItems];
                      next[idx] = e.target.value;
                      setChecklistItems(next);
                    }}
                  />
                  {checklistItems.length > 1 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 shrink-0 text-destructive"
                      onClick={() =>
                        setChecklistItems((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {reportingMethod === "METRIC" && (
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="apv-metric-val" className="text-xs">
                Target Angka *
              </Label>
              <Input
                id="apv-metric-val"
                type="number"
                step="any"
                min="0.1"
                placeholder="Contoh: 4"
                value={targetMetricValue}
                onChange={(e) => setTargetMetricValue(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="apv-metric-unit" className="text-xs">
                Satuan Target *
              </Label>
              <Input
                id="apv-metric-unit"
                placeholder="Contoh: video/bulan, santri, kamar"
                value={targetMetricUnit}
                onChange={(e) => setTargetMetricUnit(e.target.value)}
              />
            </div>
          </div>
        )}

        {reportingMethod === "DOCUMENTATION" && (
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Jenis Bukti Utama</Label>
              <Select
                value={requirementType}
                onValueChange={(v) =>
                  setRequirementType(v as ProgramRequirementType)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PHOTO">Foto Dokumentasi</SelectItem>
                  <SelectItem value="DOCUMENT">Dokumen / PDF</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="apv-min-uploads" className="text-xs">
                Minimal Lampiran
              </Label>
              <Input
                id="apv-min-uploads"
                type="number"
                min={1}
                max={10}
                value={minUploads}
                onChange={(e) => setMinUploads(e.target.value)}
              />
            </div>
          </div>
        )}
      </div>

      {/* 2. Mode Waktu & Toleransi (Keputusan Rapat) */}
      <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
        <p className="text-sm font-semibold">
          2. Mode Waktu, Toleransi Telat &amp; Bukti Kamera
        </p>

        <div className="space-y-1.5">
          <Label className="text-xs">Mode Waktu Pelaporan *</Label>
          <Select
            value={timingMode}
            onValueChange={(v) => setTimingMode(v as TimingMode)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMING_MODE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {TIMING_MODE_OPTIONS.find((o) => o.value === timingMode)?.desc}
          </p>
        </div>

        {isClockMode && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="apv-grace" className="text-xs">
                Toleransi Keterlambatan (menit)
              </Label>
              <Input
                id="apv-grace"
                type="number"
                min={0}
                max={60}
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(e.target.value)}
              />
            </div>
            {timingMode === "START_FINISH_AUTO" && (
              <div className="space-y-1.5">
                <Label htmlFor="apv-duration" className="text-xs">
                  Batas Auto-Close Sesi (menit)
                </Label>
                <Input
                  id="apv-duration"
                  type="number"
                  min={15}
                  max={720}
                  value={sessionDurationMinutes}
                  onChange={(e) => setSessionDurationMinutes(e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        <div className="flex items-start gap-2.5 pt-1">
          <Checkbox
            id="apv-live-camera"
            checked={requireLiveCamera}
            onCheckedChange={(checked) =>
              setRequireLiveCamera(Boolean(checked))
            }
          />
          <div className="space-y-0.5 leading-none">
            <Label htmlFor="apv-live-camera" className="text-xs font-medium">
              Wajib Foto Kamera Langsung (Anti-Galeri)
            </Label>
            <p className="text-xs text-muted-foreground">
              Pelapor harus mengambil foto langsung dari kamera HP saat bertugas
              (opsi galeri dinonaktifkan).
            </p>
          </div>
        </div>
      </div>

      {/* 3. Catatan Keputusan */}
      <div className="space-y-1.5">
        <Label htmlFor="apv-note" className="text-xs">
          Catatan Keputusan Rapat (Opsional)
        </Label>
        <Textarea
          id="apv-note"
          rows={2}
          placeholder="Catatan tambahan dari Ketua/Admin terkait pelaksanaan..."
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
        />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Batal
        </Button>
        <Button
          type="submit"
          className="bg-emerald-600 hover:bg-emerald-700"
          disabled={reviewMutation.isPending}
        >
          {reviewMutation.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="mr-2 h-4 w-4" />
          )}
          Simpan &amp; Setujui Program
        </Button>
      </DialogFooter>
    </form>
  );
}
