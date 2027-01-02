"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Pencil,
  Loader2,
  ClipboardCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Lock,
  Info,
  ArrowRight,
  X,
} from "lucide-react";
import type { ScheduleType } from "@/generated/prisma/enums";
import {
  useCreateRpkProgram,
  useDeleteRpkProgram,
  useRpkWorkspace,
  useUpdateRpkProgram,
  type RpkProgramItem,
} from "@/hooks/use-rpk";
import { useConfirmation } from "@/contexts/confirmation-context";
import { cn } from "@/lib/utils";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { SmartTextEditor } from "@/components/shared/smart-text-editor";
import { FormattedText } from "@/components/shared/formatted-text";
import { TimeInput24h } from "@/components/shared/time-input-24h";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const DAYS_OF_WEEK = [
  { value: 1, label: "Sen" },
  { value: 2, label: "Sel" },
  { value: 3, label: "Rab" },
  { value: 4, label: "Kam" },
  { value: 5, label: "Jum" },
  { value: 6, label: "Sab" },
  { value: 0, label: "Min" },
];

const CATEGORY_ORDER: ScheduleType[] = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "INCIDENTAL",
  "CUSTOM",
];

const CATEGORY_LABELS: Record<ScheduleType, string> = {
  DAILY: "Harian",
  WEEKLY: "Mingguan",
  MONTHLY: "Bulanan",
  INCIDENTAL: "Insidental",
  CUSTOM: "Kustom",
};

interface SlotFormItem {
  label: string;
  time: string;
}

export default function SetoranRpkPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const isCoordinator = session?.user?.role === "KOORDINATOR";
  const userDivisionId = session?.user?.divisionId ?? "";
  const { confirm } = useConfirmation();

  const formCardRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isError, refetch } = useRpkWorkspace();
  const createMutation = useCreateRpkProgram();
  const updateMutation = useUpdateRpkProgram();
  const deleteMutation = useDeleteRpkProgram();

  const period = data?.period ?? null;
  const cabinets = useMemo(() => data?.cabinets ?? [], [data?.cabinets]);
  const programs = useMemo(() => data?.programs ?? [], [data?.programs]);

  const [selectedDivisionId, setSelectedDivisionId] = useState<string>("");
  const effectiveDivisionId = useMemo(() => {
    if (!isAdmin) return userDivisionId;
    if (
      selectedDivisionId &&
      cabinets.some((c) => c.divisionId === selectedDivisionId)
    ) {
      return selectedDivisionId;
    }
    return cabinets[0]?.divisionId ?? "";
  }, [isAdmin, userDivisionId, selectedDivisionId, cabinets]);

  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [scheduleType, setScheduleType] = useState<ScheduleType>("DAILY");
  const [mechanism, setMechanism] = useState("");
  const [targetOutcome, setTargetOutcome] = useState("");
  const [description, setDescription] = useState("");
  const [scheduleDays, setScheduleDays] = useState<number[]>([
    1, 2, 3, 4, 5, 6, 0,
  ]);
  const [monthDaysText, setMonthDaysText] = useState("1");
  const [slots, setSlots] = useState<SlotFormItem[]>([
    { label: "", time: "08:00" },
  ]);

  const divisionPrograms = useMemo(() => {
    return programs
      .filter((p) => p.divisionId === effectiveDivisionId)
      .sort(
        (a, b) =>
          CATEGORY_ORDER.indexOf(a.scheduleType) -
          CATEGORY_ORDER.indexOf(b.scheduleType)
      );
  }, [programs, effectiveDivisionId]);

  const isLocked = Boolean(
    period?.isRpkRatified || (!isAdmin && period?.isRpkSubmissionLocked)
  );

  function resetForm() {
    setEditingId(null);
    setName("");
    setScheduleType("DAILY");
    setMechanism("");
    setTargetOutcome("");
    setDescription("");
    setScheduleDays([1, 2, 3, 4, 5, 6, 0]);
    setMonthDaysText("1");
    setSlots([{ label: "", time: "08:00" }]);
  }

  function startEdit(prog: RpkProgramItem) {
    setEditingId(prog.id);
    if (isAdmin) setSelectedDivisionId(prog.divisionId);
    setName(prog.name);
    setScheduleType(prog.scheduleType);
    setMechanism(prog.mechanism ?? "");
    setTargetOutcome(prog.targetOutcome ?? "");
    setDescription(prog.description ?? "");
    setScheduleDays(
      prog.scheduleDays.length > 0 ? prog.scheduleDays : [1, 2, 3, 4, 5, 6, 0]
    );
    setMonthDaysText(
      prog.scheduleMonthDays.length > 0
        ? prog.scheduleMonthDays.join(", ")
        : "1"
    );

    if (Array.isArray(prog.scheduleSlots) && prog.scheduleSlots.length > 0) {
      setSlots(
        prog.scheduleSlots.map((s) => ({
          label: s.label ?? "",
          time: s.time,
        }))
      );
    } else if (prog.scheduleTime) {
      setSlots([{ label: "", time: prog.scheduleTime }]);
    } else {
      setSlots([]);
    }

    formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggleDay(day: number) {
    setScheduleDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  function addSlot() {
    if (slots.length >= 10) {
      toast.error("Maksimal 10 shift/sesi per hari");
      return;
    }
    setSlots((prev) => [...prev, { label: `Shift ${prev.length + 1}`, time: "12:00" }]);
  }

  function removeSlot(idx: number) {
    setSlots((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateSlot(idx: number, patch: Partial<SlotFormItem>) {
    setSlots((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!period || !effectiveDivisionId) return;

    const parsedMonthDays =
      scheduleType === "MONTHLY"
        ? monthDaysText
            .split(/[,\s]+/)
            .map((v) => Number(v.trim()))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31)
        : [];

    const cleanedSlots = slots
      .filter((s) => s.time.trim().length > 0)
      .map((s) => ({ label: s.label.trim(), time: s.time.trim() }));

    const payload = {
      divisionId: effectiveDivisionId,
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
      scheduleTime: cleanedSlots[0]?.time || null,
      scheduleSlots: cleanedSlots.length > 0 ? cleanedSlots : null,
    };

    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, ...payload });
        toast.success("Draf program kerja RPK berhasil diperbarui");
      } else {
        await createMutation.mutateAsync({ periodId: period.id, ...payload });
        toast.success("Draf program kerja RPK berhasil disetorkan");
      }
      resetForm();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan draf RPK"
      );
    }
  }

  async function handleDelete(prog: RpkProgramItem) {
    const ok = await confirm({
      title: `Hapus draf "${prog.name}"?`,
      description: "Draf program kerja ini akan dihapus dari daftar setoran RPK.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;

    try {
      await deleteMutation.mutateAsync(prog.id);
      if (editingId === prog.id) resetForm();
      toast.success(`"${prog.name}" dihapus`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus draf"
      );
    }
  }

  if (!isAdmin && !isCoordinator) {
    return (
      <PageContent title="Setoran Draf RPK">
        <EmptyState
          title="Akses Terbatas"
          description="Halaman ini hanya dapat diakses oleh Admin dan Koordinator divisi."
        />
      </PageContent>
    );
  }

  if (isLoading) {
    return <LoadingState label="Memuat halaman setoran draf RPK..." />;
  }

  if (isError || !data) {
    return (
      <PageContent title="Setoran Draf RPK">
        <ErrorState title="Gagal memuat data RPK" onRetry={() => refetch()} />
      </PageContent>
    );
  }

  if (!period) {
    return (
      <PageContent title="Setoran Draf RPK">
        <EmptyState
          title="Belum ada periode aktif"
          description="Periode kepengurusan belum dibuat oleh Admin."
        />
      </PageContent>
    );
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const activeDivisionName =
    cabinets.find((c) => c.divisionId === effectiveDivisionId)?.name ??
    "Divisi Anda";

  return (
    <PageContent
      title="Setoran Draf RPK"
      description={`Periode ${period.name} • Susun usulan program kerja (Harian, Mingguan, Bulanan, Insidental) dengan lega sebelum dibahas di RPK.`}
      actions={
        <Button asChild size="sm" variant="outline">
          <Link href="/dashboard/rpk">
            <ClipboardCheck className="mr-1.5 h-4 w-4" />
            Buka Ruang Rapat RPK
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      }
    >
      {isLocked && (
        <Alert className="border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30">
          <Lock className="h-4 w-4 text-amber-600" />
          <AlertTitle>
            {period.isRpkRatified
              ? "RPK Sudah Disahkan"
              : "Setoran Draf RPK Sedang Dikunci"}
          </AlertTitle>
          <AlertDescription className="text-xs">
            {period.isRpkRatified
              ? "RPK periode ini sudah disahkan dan tidak dapat diubah lagi."
              : "Admin sedang mengunci setoran draf untuk proses pembahasan rapat RPK."}
          </AlertDescription>
        </Alert>
      )}

      {/* Full-page Spacious Draft Form */}
      {!isLocked && (
        <Card ref={formCardRef} className="border-primary/20">
          <CardHeader className="border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">
                  {editingId
                    ? "Edit Draf Program Kerja"
                    : "Form Setoran Draf Program Kerja Baru"}
                </CardTitle>
                <CardDescription className="text-xs">
                  Fokus isi substansi program kerja. Model pelaporan, toleransi
                  waktu, dan aturan bukti akan ditetapkan oleh Ketua/Admin saat
                  pembahasan RPK.
                </CardDescription>
              </div>
              {editingId && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={resetForm}
                >
                  <X className="mr-1 h-4 w-4" />
                  Batal Edit
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-5">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Row 1: Divisi & Kategori */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Kabinet / Divisi *</Label>
                  {isAdmin ? (
                    <Select
                      value={effectiveDivisionId}
                      onValueChange={setSelectedDivisionId}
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
                  ) : (
                    <Input value={activeDivisionName} disabled />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Kategori Program Kerja *</Label>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {(["DAILY", "WEEKLY", "MONTHLY", "INCIDENTAL"] as const).map(
                      (cat) => (
                        <Button
                          key={cat}
                          type="button"
                          size="sm"
                          variant={scheduleType === cat ? "default" : "outline"}
                          className="h-9 text-xs"
                          onClick={() => {
                            setScheduleType(cat);
                            if (cat === "INCIDENTAL") {
                              setSlots([]);
                            } else if (slots.length === 0) {
                              setSlots([{ label: "", time: "08:00" }]);
                            }
                          }}
                        >
                          {CATEGORY_LABELS[cat]}
                        </Button>
                      )
                    )}
                  </div>
                </div>
              </div>

              {/* Row 2: Nama Program */}
              <div className="space-y-1.5">
                <Label htmlFor="draft-name">Nama Program Kerja *</Label>
                <Input
                  id="draft-name"
                  placeholder="Contoh: Jaga Pelayanan Tamu, Pengobrakan Shalat Berjamaah, Pembuatan Video Profil"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              {/* Row 3: Mekanisme & Target Capaian with Smart Text Editor */}
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="draft-mechanism">
                    Mekanisme Pelaksanaan *
                  </Label>
                  <SmartTextEditor
                    id="draft-mechanism"
                    rows={6}
                    value={mechanism}
                    onChange={setMechanism}
                    required
                    placeholder="Tulis langkah pelaksanaan program (bisa gunakan tombol Poin / Nomor di atas)..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="draft-target">Target Capaian *</Label>
                  <SmartTextEditor
                    id="draft-target"
                    rows={6}
                    value={targetOutcome}
                    onChange={setTargetOutcome}
                    required
                    placeholder="Tulis target capaian yang ingin dievaluasi tiap bulan (bisa gunakan Poin / Nomor)..."
                  />
                </div>
              </div>

              {/* Row 4: Waktu Pelaksanaan + Multi-Shift Slots */}
              <div className="space-y-4 rounded-lg border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">Waktu Pelaksanaan</p>
                    <p className="text-xs text-muted-foreground">
                      Jika 1 hari ada beberapa shift/jadwal (misal Jaga
                      Pelayanan 4 shift atau Pengobrakan 5 waktu shalat),
                      tambahkan beberapa slot jam di bawah.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={addSlot}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Tambah Shift / Jam
                  </Button>
                </div>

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
                            className="h-8 px-3 text-xs"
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
                    <Label htmlFor="draft-mdays" className="text-xs">
                      Tanggal Pelaksanaan per Bulan (pisahkan koma, misal: 1,
                      15) *
                    </Label>
                    <Input
                      id="draft-mdays"
                      value={monthDaysText}
                      onChange={(e) => setMonthDaysText(e.target.value)}
                      placeholder="1, 15"
                      className="max-w-xs"
                    />
                  </div>
                )}

                {/* Multi-Shift Time Slots */}
                <div className="space-y-2">
                  <Label className="text-xs">
                    Jam / Shift Pelaksanaan (WIB — kosongkan jika tanpa jam
                    pasti, misal tugas riset)
                  </Label>
                  {slots.length === 0 ? (
                    <p className="rounded-md border border-dashed bg-background p-3 text-xs text-muted-foreground">
                      Tidak ada jam tetap (fleksibel / berbasis tanggal saja).
                      Klik <strong>+ Tambah Shift / Jam</strong> jika ingin
                      menentukan jam.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {slots.map((slot, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col gap-2 rounded-md border bg-background p-2.5 sm:flex-row sm:items-center"
                        >
                          <Input
                            placeholder={
                              slots.length > 1
                                ? `Nama shift #${idx + 1} (misal: Shift Pagi)`
                                : "Label sesi (opsional, misal: Shift Pagi)"
                            }
                            value={slot.label}
                            onChange={(e) =>
                              updateSlot(idx, { label: e.target.value })
                            }
                            className="flex-1"
                          />
                          <div className="flex items-center justify-between gap-2 sm:justify-start">
                            <TimeInput24h
                              value={slot.time}
                              onChange={(time) => updateSlot(idx, { time })}
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 shrink-0 text-destructive"
                              onClick={() => removeSlot(idx)}
                              title="Hapus shift"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Row 5: Catatan Tambahan */}
              <div className="space-y-1.5">
                <Label htmlFor="draft-desc">Catatan Tambahan (Opsional)</Label>
                <Textarea
                  id="draft-desc"
                  rows={2}
                  placeholder="Catatan tambahan atau keterangan khusus untuk pimpinan rapat..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Info className="h-4 w-4 shrink-0 text-primary" />
                  Model laporan &amp; toleransi keterlambatan ditentukan oleh
                  Ketua/Admin pada saat pembahasan RPK.
                </p>
                <div className="flex items-center gap-2">
                  {editingId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetForm}
                      disabled={isSaving}
                    >
                      Batal
                    </Button>
                  )}
                  <Button type="submit" disabled={isSaving}>
                    {isSaving && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    {editingId
                      ? "Simpan Perubahan Draf"
                      : "Setor Draf Program Kerja"}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* List of Submitted Drafts for Selected Division */}
      <Card>
        <CardHeader className="border-b pb-3">
          <CardTitle className="text-lg">
            Daftar Draf RPK — {activeDivisionName} ({divisionPrograms.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Setiap divisi wajib memiliki minimal 1 program kerja disetujui
            sebelum RPK periode disahkan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          {divisionPrograms.length === 0 ? (
            <EmptyState
              title="Belum ada draf program kerja"
              description="Gunakan formulir di atas untuk menyetorkan draf program kerja divisi Anda."
            />
          ) : (
            divisionPrograms.map((prog, idx) => {
              const canEdit =
                !isLocked &&
                (isAdmin ||
                  prog.rpkStatus === "PENDING" ||
                  prog.rpkStatus === "REVISION_NEEDED");

              const slotList =
                Array.isArray(prog.scheduleSlots) &&
                prog.scheduleSlots.length > 0
                  ? prog.scheduleSlots
                  : prog.scheduleTime
                    ? [{ label: "", time: prog.scheduleTime }]
                    : [];

              return (
                <div
                  key={prog.id}
                  className={cn(
                    "space-y-2.5 rounded-lg border p-4",
                    prog.rpkStatus === "REVISION_NEEDED" &&
                      "border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20",
                    prog.rpkStatus === "APPROVED" &&
                      "border-emerald-200 bg-emerald-50/30 dark:border-emerald-900/50"
                  )}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-mono text-muted-foreground">
                          #{idx + 1}
                        </span>
                        <h4 className="font-semibold text-base">{prog.name}</h4>
                        <Badge variant="secondary" className="text-xs">
                          {CATEGORY_LABELS[prog.scheduleType]}
                        </Badge>
                        {prog.rpkStatus === "APPROVED" && (
                          <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Disetujui
                          </Badge>
                        )}
                        {prog.rpkStatus === "PENDING" && (
                          <Badge variant="outline" className="text-xs">
                            <Clock className="mr-1 h-3 w-3" />
                            Menunggu Rapat
                          </Badge>
                        )}
                        {prog.rpkStatus === "REVISION_NEEDED" && (
                          <Badge
                            variant="outline"
                            className="border-amber-400 bg-amber-100 text-xs text-amber-900"
                          >
                            <AlertTriangle className="mr-1 h-3 w-3" />
                            Perlu Revisi
                          </Badge>
                        )}
                        {prog.rpkStatus === "REJECTED" && (
                          <Badge variant="destructive" className="text-xs">
                            <XCircle className="mr-1 h-3 w-3" />
                            Ditolak
                          </Badge>
                        )}
                      </div>

                      {slotList.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {slotList.map((s, sIdx) => (
                            <Badge
                              key={sIdx}
                              variant="outline"
                              className="text-[11px] font-normal"
                            >
                              {s.label ? `${s.label}: ` : ""}
                              {s.time} WIB
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>

                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => startEdit(prog)}
                        >
                          <Pencil className="mr-1 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive"
                          onClick={() => handleDelete(prog)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-3 rounded-md bg-background/80 p-3 text-xs sm:grid-cols-2">
                    <div>
                      <p className="mb-1 font-semibold text-muted-foreground">
                        Mekanisme Pelaksanaan:
                      </p>
                      <FormattedText text={prog.mechanism} />
                    </div>
                    <div>
                      <p className="mb-1 font-semibold text-muted-foreground">
                        Target Capaian:
                      </p>
                      <FormattedText text={prog.targetOutcome} />
                    </div>
                  </div>

                  {prog.rpkReviewNote && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      <strong>Catatan Rapat / Revisi:</strong>{" "}
                      {prog.rpkReviewNote}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </PageContent>
  );
}
