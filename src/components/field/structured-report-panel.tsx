"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  ListChecks,
  Target,
  TrendingUp,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Loader2,
  Save,
} from "lucide-react";
import {
  useAutoSaveSession,
  type ChecklistPayloadItem,
  type Session,
} from "@/hooks/use-sessions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface StructuredReportPanelProps {
  session: Session;
  isEditable: boolean;
}

export function StructuredReportPanel({
  session,
  isEditable,
}: StructuredReportPanelProps) {
  const autoSaveMutation = useAutoSaveSession();
  const program = session.schedule.program;
  const reportingMethod = program.reportingMethod ?? "DOCUMENTATION";
  const timingMode = program.timingMode ?? "DEADLINE_TIME";

  const initialChecklist: ChecklistPayloadItem[] = Array.isArray(
    session.checklistPayload
  )
    ? session.checklistPayload
    : Array.isArray(program.checklistItems)
      ? program.checklistItems.map((label) => ({ label, checked: false }))
      : [];

  const [checklist, setChecklist] =
    useState<ChecklistPayloadItem[]>(initialChecklist);
  const [metricValue, setMetricValue] = useState<string>(
    session.metricValue != null ? String(session.metricValue) : ""
  );
  const [progressPercent, setProgressPercent] = useState<number>(
    session.progressPercent ?? 0
  );
  const [summaryNote, setSummaryNote] = useState<string>(
    session.summaryNote ?? ""
  );
  const [followUpNote, setFollowUpNote] = useState<string>(
    session.followUpNote ?? ""
  );
  const [savedLabel, setSavedLabel] = useState<string | null>(null);

  const canAddPostNote =
    !isEditable && timingMode === "SINGLE_CHECKIN" && session.status !== "DRAFT";

  async function savePatch(patch: Parameters<typeof autoSaveMutation.mutateAsync>[0]) {
    try {
      await autoSaveMutation.mutateAsync(patch);
      setSavedLabel("Tersimpan otomatis");
      setTimeout(() => setSavedLabel(null), 2500);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan draft"
      );
    }
  }

  function handleToggleChecklist(index: number) {
    if (!isEditable) return;
    const next = checklist.map((item, i) =>
      i === index ? { ...item, checked: !item.checked } : item
    );
    setChecklist(next);
    void savePatch({ id: session.id, checklistPayload: next });
  }

  function handleSaveMetric() {
    if (!isEditable) return;
    const parsed = metricValue.trim() === "" ? null : Number(metricValue);
    if (parsed !== null && (Number.isNaN(parsed) || parsed < 0)) {
      toast.error("Nilai realisasi harus berupa angka >= 0");
      return;
    }
    void savePatch({ id: session.id, metricValue: parsed });
  }

  function handleProgressChange(val: number) {
    if (!isEditable) return;
    const clamped = Math.max(0, Math.min(100, val));
    setProgressPercent(clamped);
    void savePatch({ id: session.id, progressPercent: clamped });
  }

  const checkedCount = checklist.filter((c) => c.checked).length;
  const checklistPct =
    checklist.length > 0
      ? Math.round((checkedCount / checklist.length) * 100)
      : 0;

  const metricNum = metricValue.trim() === "" ? null : Number(metricValue);
  const metricPct =
    metricNum != null &&
    !Number.isNaN(metricNum) &&
    program.targetMetricValue &&
    program.targetMetricValue > 0
      ? Math.min(100, Math.round((metricNum / program.targetMetricValue) * 100))
      : null;

  return (
    <div className="space-y-4">
      {/* Timeliness & Verification Status Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {session.timelinessStatus === "ON_TIME" && (
          <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Tepat Waktu
          </Badge>
        )}
        {session.timelinessStatus === "ON_TIME_GRACE" && (
          <Badge
            variant="outline"
            className="border-emerald-300 bg-emerald-50 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <Clock className="mr-1 h-3 w-3" />
            Tepat Waktu (Toleransi +{session.lateMinutes ?? 0} mnt)
          </Badge>
        )}
        {session.timelinessStatus === "LATE" && (
          <Badge variant="destructive" className="text-xs">
            <AlertTriangle className="mr-1 h-3 w-3" />
            {(session.lateDays ?? 0) > 0
              ? `Terlambat ${session.lateDays} hari`
              : `Terlambat ${session.lateMinutes ?? 0} menit`}
          </Badge>
        )}
        {session.isAutoClosed && (
          <Badge variant="secondary" className="text-xs">
            Ditutup Otomatis (Auto-Close)
          </Badge>
        )}
        {session.verificationStatus === "VERIFIED" && (
          <Badge className="bg-teal-600 hover:bg-teal-600 text-xs">
            <ShieldCheck className="mr-1 h-3 w-3" />
            Terverifikasi Admin
          </Badge>
        )}
        {session.verificationStatus === "INVALID" && (
          <Badge variant="destructive" className="text-xs">
            <ShieldAlert className="mr-1 h-3 w-3" />
            Tidak Valid: {session.verificationNote || "Ditolak Admin"}
          </Badge>
        )}
      </div>

      {/* Structured Report Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                {reportingMethod === "CHECKLIST" && (
                  <>
                    <ListChecks className="h-4 w-4 text-teal-600" />
                    Checklist Pelaksanaan
                  </>
                )}
                {reportingMethod === "METRIC" && (
                  <>
                    <Target className="h-4 w-4 text-sky-600" />
                    Input Realisasi Target Angka
                  </>
                )}
                {reportingMethod === "PROGRESS" && (
                  <>
                    <TrendingUp className="h-4 w-4 text-violet-600" />
                    Update Progres Pelaksanaan
                  </>
                )}
                {reportingMethod === "DOCUMENTATION" && (
                  <>
                    <FileText className="h-4 w-4 text-amber-600" />
                    Ringkasan / Berita Acara
                  </>
                )}
              </CardTitle>
              <CardDescription className="text-xs">
                {program.targetOutcome
                  ? `Target RPK: ${program.targetOutcome}`
                  : "Isi data laporan untuk evaluasi bulanan"}
              </CardDescription>
            </div>

            {autoSaveMutation.isPending ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Menyimpan...
              </span>
            ) : savedLabel ? (
              <span className="text-xs font-medium text-emerald-600">
                {savedLabel}
              </span>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* CHECKLIST METHOD */}
          {reportingMethod === "CHECKLIST" && (
            <div className="space-y-3">
              {checklist.length > 0 ? (
                <>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>Kelengkapan Checklist</span>
                      <span>
                        {checkedCount}/{checklist.length} ({checklistPct}%)
                      </span>
                    </div>
                    <Progress value={checklistPct} className="h-2" />
                  </div>
                  <div className="divide-y rounded-lg border">
                    {checklist.map((item, idx) => (
                      <label
                        key={idx}
                        className="flex cursor-pointer items-start gap-3 p-3 text-sm hover:bg-muted/30"
                      >
                        <Checkbox
                          checked={item.checked}
                          disabled={!isEditable}
                          onCheckedChange={() => handleToggleChecklist(idx)}
                          className="mt-0.5"
                        />
                        <span
                          className={
                            item.checked
                              ? "line-through text-muted-foreground"
                              : ""
                          }
                        >
                          {item.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Tidak ada poin checklist khusus. Silakan isi ringkasan
                  pelaksanaan di bawah.
                </p>
              )}
            </div>
          )}

          {/* METRIC METHOD */}
          {reportingMethod === "METRIC" && (
            <div className="space-y-3">
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="report-metric" className="text-xs">
                    Realisasi ({program.targetMetricUnit || "satuan"})
                    {program.targetMetricValue != null
                      ? ` — Target: ${program.targetMetricValue} ${program.targetMetricUnit ?? ""}`
                      : ""}
                  </Label>
                  <Input
                    id="report-metric"
                    type="number"
                    step="any"
                    min={0}
                    disabled={!isEditable}
                    value={metricValue}
                    onChange={(e) => setMetricValue(e.target.value)}
                    onBlur={handleSaveMetric}
                    placeholder="Masukkan angka realisasi..."
                  />
                </div>
                {isEditable && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleSaveMetric}
                    disabled={autoSaveMutation.isPending}
                  >
                    <Save className="mr-1 h-3.5 w-3.5" />
                    Simpan
                  </Button>
                )}
              </div>
              {metricPct !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Capaian terhadap target</span>
                    <span className="font-semibold text-foreground">
                      {metricPct}%
                    </span>
                  </div>
                  <Progress value={metricPct} className="h-2" />
                </div>
              )}
            </div>
          )}

          {/* PROGRESS METHOD */}
          {reportingMethod === "PROGRESS" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Persentase Progres Saat Ini</Label>
                <span className="text-lg font-bold text-primary">
                  {progressPercent}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={!isEditable}
                value={progressPercent}
                onChange={(e) => setProgressPercent(Number(e.target.value))}
                onMouseUp={() => handleProgressChange(progressPercent)}
                onTouchEnd={() => handleProgressChange(progressPercent)}
                className="w-full accent-primary"
              />
              {isEditable && (
                <div className="flex flex-wrap gap-1.5">
                  {[0, 25, 50, 75, 100].map((v) => (
                    <Button
                      key={v}
                      type="button"
                      size="sm"
                      variant={progressPercent === v ? "default" : "outline"}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => handleProgressChange(v)}
                    >
                      {v}%
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Summary Note (available on all methods) */}
          <div className="space-y-1.5">
            <Label htmlFor="report-summary" className="text-xs">
              Ringkasan Pelaksanaan / Keterangan{" "}
              {reportingMethod === "DOCUMENTATION" ? "(Berita Acara)" : "(Opsional)"}
            </Label>
            <Textarea
              id="report-summary"
              rows={3}
              disabled={!isEditable && !canAddPostNote}
              value={summaryNote}
              onChange={(e) => setSummaryNote(e.target.value)}
              onBlur={() => {
                if (isEditable || canAddPostNote) {
                  void savePatch({
                    id: session.id,
                    summaryNote: summaryNote.trim() || null,
                  });
                }
              }}
              placeholder="Catat ringkasan hasil kegiatan, jumlah peserta, atau temuan penting di lapangan..."
            />
          </div>

          {/* Optional Follow-Up Note */}
          {(isEditable || canAddPostNote || session.followUpNote) && (
            <div className="space-y-1.5">
              <Label htmlFor="report-followup" className="text-xs">
                Rencana Tindak Lanjut (Jika Ada Temuan / Kendala)
              </Label>
              <Textarea
                id="report-followup"
                rows={2}
                disabled={!isEditable && !canAddPostNote}
                value={followUpNote}
                onChange={(e) => setFollowUpNote(e.target.value)}
                onBlur={() => {
                  if (isEditable || canAddPostNote) {
                    void savePatch({
                      id: session.id,
                      followUpNote: followUpNote.trim() || null,
                    });
                  }
                }}
                placeholder="Contoh: Akan dikoordinasikan dengan bagian sarana besok pagi..."
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
