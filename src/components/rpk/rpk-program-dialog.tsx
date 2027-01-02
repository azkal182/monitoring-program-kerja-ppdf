"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Loader2 } from "lucide-react";
import type {
  ProgramRequirementType,
  ReportingMethod,
  ScheduleType,
  TimingMode,
} from "@/generated/prisma/enums";
import {
  useCreateRpkProgram,
  useUpdateRpkProgram,
  type RpkCabinetSummary,
  type RpkProgramItem,
} from "@/hooks/use-rpk";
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

const DAYS_OF_WEEK = [
  { value: 1, label: "Sen" },
  { value: 2, label: "Sel" },
  { value: 3, label: "Rab" },
  { value: 4, label: "Kam" },
  { value: 5, label: "Jum" },
  { value: 6, label: "Sab" },
  { value: 0, label: "Min" },
];

const CATEGORY_OPTIONS: Array<{
  value: ScheduleType;
  label: string;
  desc: string;
}> = [
  { value: "DAILY", label: "Harian", desc: "Berjalan rutin tiap hari / hari tertentu" },
  { value: "WEEKLY", label: "Mingguan", desc: "Berjalan 1–2x dalam seminggu" },
  { value: "MONTHLY", label: "Bulanan", desc: "Berjalan pada tanggal tertentu tiap bulan" },
  { value: "INCIDENTAL", label: "Insidental", desc: "Agenda khusus / sesuai kebutuhan" },
];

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
    desc: "Cocok untuk Jaga Pelayanan / Piket. Telat dihitung dari jam lapor (toleransi 5 menit).",
  },
  {
    value: "START_FINISH_AUTO",
    label: "Mulai Sesi + Auto-Save & Auto-Close",
    desc: "Cocok untuk Pengobrakan multi-area. Telat dihitung dari jam Mulai; jika lupa klik Selesai otomatis ditutup.",
  },
  {
    value: "DEADLINE_TIME",
    label: "Batas Jam (Deadline Jam)",
    desc: "Laporan 1x kirim sebelum jam batas (+ toleransi 5 menit).",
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

interface RpkProgramDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  periodId: string;
  cabinets: RpkCabinetSummary[];
  isAdmin: boolean;
  defaultDivisionId?: string;
  editingProgram?: RpkProgramItem | null;
}

export function RpkProgramDialog(props: RpkProgramDialogProps) {
  const { open, onOpenChange, editingProgram, defaultDivisionId } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editingProgram
              ? "Edit Program Kerja RPK"
              : "Setor Draf Program Kerja (RPK)"}
          </DialogTitle>
          <DialogDescription>
            Isi detail program kerja, mekanisme pelaksanaan, waktu, target
            capaian, serta model pelaporan untuk dibahas pada RPK.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <RpkProgramForm
            key={`${editingProgram?.id ?? "new"}-${defaultDivisionId ?? ""}`}
            {...props}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RpkProgramForm({
  onOpenChange,
  periodId,
  cabinets,
  isAdmin,
  defaultDivisionId,
  editingProgram,
}: RpkProgramDialogProps) {
  const createMutation = useCreateRpkProgram();
  const updateMutation = useUpdateRpkProgram();

  const [divisionId, setDivisionId] = useState(
    editingProgram?.divisionId || defaultDivisionId || cabinets[0]?.divisionId || ""
  );
  const [name, setName] = useState(editingProgram?.name ?? "");
  const [scheduleType, setScheduleType] = useState<ScheduleType>(
    editingProgram?.scheduleType ?? "DAILY"
  );
  const [mechanism, setMechanism] = useState(editingProgram?.mechanism ?? "");
  const [targetOutcome, setTargetOutcome] = useState(
    editingProgram?.targetOutcome ?? ""
  );
  const [description, setDescription] = useState(
    editingProgram?.description ?? ""
  );

  const [scheduleDays, setScheduleDays] = useState<number[]>(
    editingProgram && editingProgram.scheduleDays.length > 0
      ? editingProgram.scheduleDays
      : [1, 2, 3, 4, 5, 6, 0]
  );
  const [monthDaysText, setMonthDaysText] = useState(
    editingProgram && editingProgram.scheduleMonthDays.length > 0
      ? editingProgram.scheduleMonthDays.join(", ")
      : "1"
  );
  const [scheduleTime, setScheduleTime] = useState(
    editingProgram?.scheduleTime ?? "08:00"
  );

  const [reportingMethod, setReportingMethod] = useState<ReportingMethod>(
    editingProgram?.reportingMethod ?? "CHECKLIST"
  );
  const [timingMode, setTimingMode] = useState<TimingMode>(
    editingProgram?.timingMode ?? "SINGLE_CHECKIN"
  );
  const [graceMinutes, setGraceMinutes] = useState(
    String(editingProgram?.graceMinutes ?? 5)
  );
  const [sessionDurationMinutes, setSessionDurationMinutes] = useState(
    String(editingProgram?.sessionDurationMinutes ?? 120)
  );
  const [requireLiveCamera, setRequireLiveCamera] = useState(
    Boolean(editingProgram?.requireLiveCamera)
  );

  const [checklistItems, setChecklistItems] = useState<string[]>(
    editingProgram &&
      Array.isArray(editingProgram.checklistItems) &&
      editingProgram.checklistItems.length > 0
      ? editingProgram.checklistItems
      : [""]
  );
  const [targetMetricValue, setTargetMetricValue] = useState(
    editingProgram?.targetMetricValue != null
      ? String(editingProgram.targetMetricValue)
      : ""
  );
  const [targetMetricUnit, setTargetMetricUnit] = useState(
    editingProgram?.targetMetricUnit ?? ""
  );
  const [requirementType, setRequirementType] =
    useState<ProgramRequirementType>(
      editingProgram?.requirementType ?? "PHOTO"
    );
  const [minUploads, setMinUploads] = useState(
    String(editingProgram?.minUploads ?? 1)
  );
  const [directApprove, setDirectApprove] = useState(false);

  const requiresClockTime =
    timingMode === "SINGLE_CHECKIN" ||
    timingMode === "START_FINISH_AUTO" ||
    timingMode === "DEADLINE_TIME";

  function toggleDay(day: number) {
    setScheduleDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  function handleCategoryChange(next: ScheduleType) {
    setScheduleType(next);
    if (next === "INCIDENTAL") {
      setTimingMode("FLEXIBLE");
    } else if (next === "DAILY" && timingMode === "FLEXIBLE") {
      setTimingMode("SINGLE_CHECKIN");
    } else if (next === "MONTHLY" && timingMode === "SINGLE_CHECKIN") {
      setTimingMode("DEADLINE_DATE");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const parsedMonthDays =
      scheduleType === "MONTHLY"
        ? monthDaysText
            .split(/[,\s]+/)
            .map((v) => Number(v.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31)
        : [];

    const cleanedChecklist = checklistItems
      .map((item) => item.trim())
      .filter(Boolean);

    const payload = {
      divisionId,
      name: name.trim(),
      description: description.trim() || undefined,
      mechanism: mechanism.trim(),
      targetOutcome: targetOutcome.trim(),
      scheduleType,
      scheduleDays:
        scheduleType === "DAILY" || scheduleType === "WEEKLY"
          ? scheduleDays
          : [],
      scheduleMonthDays: parsedMonthDays,
      customDates: [],
      scheduleTime: requiresClockTime ? scheduleTime : null,
      reportingMethod,
      timingMode,
      graceMinutes: Number(graceMinutes) || 5,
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
    };

    try {
      if (editingProgram) {
        await updateMutation.mutateAsync({
          id: editingProgram.id,
          ...payload,
        });
        toast.success("Usulan program kerja RPK berhasil diperbarui");
      } else {
        await createMutation.mutateAsync({
          periodId,
          directApprove: isAdmin && directApprove,
          ...payload,
        });
        toast.success(
          isAdmin && directApprove
            ? "Program kerja RPK ditambahkan & langsung disetujui"
            : "Usulan program kerja RPK berhasil disetorkan"
        );
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan usulan RPK"
      );
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
          {/* Divisi & Kategori */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Kabinet / Divisi *</Label>
              <Select
                value={divisionId}
                onValueChange={setDivisionId}
                disabled={!isAdmin}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih kabinet/divisi" />
                </SelectTrigger>
                <SelectContent>
                  {cabinets.map((c) => (
                    <SelectItem key={c.divisionId} value={c.divisionId}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Kategori Program Kerja *</Label>
              <Select
                value={scheduleType}
                onValueChange={(v) => handleCategoryChange(v as ScheduleType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Nama Program */}
          <div className="space-y-1.5">
            <Label htmlFor="rpk-name">Nama Program Kerja *</Label>
            <Input
              id="rpk-name"
              placeholder="Contoh: Jaga Pelayanan Tamu, Pengobrakan Shalat Jamaah, Pembuatan Video Profil"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          {/* Mekanisme & Target */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="rpk-mechanism">Mekanisme Pelaksanaan *</Label>
              <Textarea
                id="rpk-mechanism"
                rows={3}
                placeholder="Jelaskan alur/cara pelaksanaan di lapangan..."
                value={mechanism}
                onChange={(e) => setMechanism(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpk-target">Target Capaian *</Label>
              <Textarea
                id="rpk-target"
                rows={3}
                placeholder="Contoh: 100% shift terisi tepat waktu, atau 4 video terbit per bulan..."
                value={targetOutcome}
                onChange={(e) => setTargetOutcome(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Waktu Pelaksanaan & Mode Waktu */}
          <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
            <p className="text-sm font-semibold">
              Waktu Pelaksanaan &amp; Mode Keterlambatan
            </p>

            {(scheduleType === "DAILY" || scheduleType === "WEEKLY") && (
              <div className="space-y-1.5">
                <Label className="text-xs">Hari Pelaksanaan *</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_OF_WEEK.map((d) => {
                    const active = scheduleDays.includes(d.value);
                    return (
                      <Button
                        key={d.value}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "outline"}
                        className="h-7 px-2.5 text-xs"
                        onClick={() => toggleDay(d.value)}
                      >
                        {d.label}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}

            {scheduleType === "MONTHLY" && (
              <div className="space-y-1.5">
                <Label htmlFor="rpk-month-days" className="text-xs">
                  Tanggal Pelaksanaan per Bulan (pisahkan koma, misal: 1, 15) *
                </Label>
                <Input
                  id="rpk-month-days"
                  value={monthDaysText}
                  onChange={(e) => setMonthDaysText(e.target.value)}
                  placeholder="1, 15"
                />
              </div>
            )}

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

            {requiresClockTime && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="rpk-time" className="text-xs">
                    Jam Jadwal / Batas (WIB) *
                  </Label>
                  <Input
                    id="rpk-time"
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rpk-grace" className="text-xs">
                    Toleransi Telat (menit)
                  </Label>
                  <Input
                    id="rpk-grace"
                    type="number"
                    min={0}
                    max={60}
                    value={graceMinutes}
                    onChange={(e) => setGraceMinutes(e.target.value)}
                  />
                </div>
                {timingMode === "START_FINISH_AUTO" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="rpk-duration" className="text-xs">
                      Batas Auto-Close (menit)
                    </Label>
                    <Input
                      id="rpk-duration"
                      type="number"
                      min={15}
                      max={720}
                      value={sessionDurationMinutes}
                      onChange={(e) =>
                        setSessionDurationMinutes(e.target.value)
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Model / Metode Pelaporan */}
          <div className="space-y-3 rounded-lg border bg-muted/20 p-3.5">
            <p className="text-sm font-semibold">
              Model Pelaporan &amp; Aturan Bukti
            </p>

            <div className="space-y-1.5">
              <Label className="text-xs">Metode Pelaporan *</Label>
              <Select
                value={reportingMethod}
                onValueChange={(v) =>
                  setReportingMethod(v as ReportingMethod)
                }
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
                  REPORTING_METHOD_OPTIONS.find(
                    (o) => o.value === reportingMethod
                  )?.desc
                }
              </p>
            </div>

            {reportingMethod === "CHECKLIST" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Daftar Item Checklist *</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => setChecklistItems((prev) => [...prev, ""])}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Tambah Item
                  </Button>
                </div>
                <div className="space-y-2">
                  {checklistItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        value={item}
                        placeholder={`Poin checklist #${idx + 1} (misal: Petugas hadir di pos)`}
                        onChange={(e) => {
                          const next = [...checklistItems];
                          next[idx] = e.target.value;
                          setChecklistItems(next);
                        }}
                      />
                      {checklistItems.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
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
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rpk-metric-val" className="text-xs">
                    Target Angka *
                  </Label>
                  <Input
                    id="rpk-metric-val"
                    type="number"
                    step="any"
                    min="0.1"
                    placeholder="Contoh: 4"
                    value={targetMetricValue}
                    onChange={(e) => setTargetMetricValue(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rpk-metric-unit" className="text-xs">
                    Satuan Target *
                  </Label>
                  <Input
                    id="rpk-metric-unit"
                    placeholder="Contoh: video/bulan, santri, kamar"
                    value={targetMetricUnit}
                    onChange={(e) => setTargetMetricUnit(e.target.value)}
                  />
                </div>
              </div>
            )}

            {reportingMethod === "DOCUMENTATION" && (
              <div className="grid gap-3 sm:grid-cols-2">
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
                  <Label htmlFor="rpk-min-uploads" className="text-xs">
                    Minimal Lampiran
                  </Label>
                  <Input
                    id="rpk-min-uploads"
                    type="number"
                    min={1}
                    max={10}
                    value={minUploads}
                    onChange={(e) => setMinUploads(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="flex items-start gap-2.5 pt-1">
              <Checkbox
                id="rpk-live-camera"
                checked={requireLiveCamera}
                onCheckedChange={(checked) =>
                  setRequireLiveCamera(Boolean(checked))
                }
              />
              <div className="space-y-0.5 leading-none">
                <Label htmlFor="rpk-live-camera" className="text-xs font-medium">
                  Wajib Foto Kamera Langsung (Anti-Galeri)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Pelapor harus mengambil foto langsung dari kamera HP saat
                  bertugas agar tidak bisa mengunggah foto stok lama.
                </p>
              </div>
            </div>
          </div>

          {/* Keterangan Tambahan */}
          <div className="space-y-1.5">
            <Label htmlFor="rpk-desc">Catatan Tambahan (Opsional)</Label>
            <Textarea
              id="rpk-desc"
              rows={2}
              placeholder="Catatan khusus atau penanggung jawab internal..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {isAdmin && !editingProgram && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
              <Checkbox
                id="rpk-direct-approve"
                checked={directApprove}
                onCheckedChange={(checked) =>
                  setDirectApprove(Boolean(checked))
                }
              />
              <Label htmlFor="rpk-direct-approve" className="text-xs font-medium">
                Langsung setujui (Approved) tanpa menunggu review
              </Label>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingProgram ? "Simpan Perubahan" : "Setor Draf RPK"}
            </Button>
          </DialogFooter>
        </form>
  );
}
