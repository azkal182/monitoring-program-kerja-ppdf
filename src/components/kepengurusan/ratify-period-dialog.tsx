"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import {
  useRatifyPeriod,
  type ManagementPeriodDetail,
} from "@/hooks/use-management";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface RatifyPeriodDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  period: ManagementPeriodDetail;
  onSelectCabinet?: (cabinetId: string) => void;
}

export function RatifyPeriodDialog({
  open,
  onOpenChange,
  period,
  onSelectCabinet,
}: RatifyPeriodDialogProps) {
  const ratifyMutation = useRatifyPeriod();
  const [note, setNote] = useState("");

  const { canRatify, blockers, warnings, cabinetsWithPending } =
    period.ratificationCheck;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canRatify) return;

    try {
      await ratifyMutation.mutateAsync({
        periodId: period.id,
        ratificationNote: note.trim() || undefined,
      });
      toast.success(
        `Hasil rapat konsolidasi "${period.name}" resmi disahkan!`
      );
      setNote("");
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal mengesahkan hasil konsolidasi"
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            Sahkan Hasil Rapat Konsolidasi
          </DialogTitle>
          <DialogDescription>
            Pengesahan akan mengunci hasil akhir rapat agar struktur kepengurusan{" "}
            <strong>{period.name}</strong> rapi dan final.
          </DialogDescription>
        </DialogHeader>

        <form
          id="ratify-period-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1"
        >
          {/* Summary */}
          <div className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/20 p-3 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Kabinet</p>
              <p className="text-lg font-bold">
                {period.summary.totalCabinets}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Anggota Sah</p>
              <p className="text-lg font-bold text-emerald-600">
                {period.summary.totalApprovedMembers}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Masih Menunggu</p>
              <p
                className={`text-lg font-bold ${
                  period.summary.totalPendingProposals > 0
                    ? "text-destructive"
                    : "text-muted-foreground"
                }`}
              >
                {period.summary.totalPendingProposals}
              </p>
            </div>
          </div>

          {/* Blockers */}
          {blockers.length > 0 ? (
            <Alert variant="destructive">
              <XCircle className="h-4 w-4" />
              <AlertTitle>Belum Dapat Disahkan</AlertTitle>
              <AlertDescription className="space-y-2 text-xs">
                <ul className="list-disc space-y-1 pl-4">
                  {blockers.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
                {cabinetsWithPending.length > 0 && onSelectCabinet && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {cabinetsWithPending.map((c) => (
                      <Button
                        key={c.cabinetId}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 bg-background text-xs text-foreground"
                        onClick={() => {
                          onSelectCabinet(c.cabinetId);
                          onOpenChange(false);
                        }}
                      >
                        Bahas {c.cabinetName} ({c.pendingCount})
                      </Button>
                    ))}
                  </div>
                )}
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <AlertTitle>Seluruh Kandidat Sudah Diputuskan</AlertTitle>
              <AlertDescription className="text-xs">
                Tidak ada lagi kandidat berstatus Menunggu. Hanya kandidat yang
                disetujui yang tercatat pada struktur resmi.
              </AlertDescription>
            </Alert>
          )}

          {/* Warnings */}
          {warnings.length > 0 && (
            <Alert className="border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <AlertTitle>Catatan Kelengkapan Struktur</AlertTitle>
              <AlertDescription className="text-xs">
                <ul className="list-disc space-y-1 pl-4">
                  {warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {canRatify && (
            <div className="space-y-1.5">
              <Label htmlFor="ratification-note">
                Catatan / Berita Acara Pengesahan (Opsional)
              </Label>
              <Textarea
                id="ratification-note"
                rows={2}
                placeholder="Contoh: Disahkan pada Rapat Pleno Konsolidasi Pengurus PPDF..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          )}
        </form>

        <DialogFooter className="shrink-0 border-t pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
          <Button
            type="submit"
            form="ratify-period-form"
            disabled={!canRatify || ratifyMutation.isPending}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {ratifyMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Mengesahkan...
              </>
            ) : (
              <>
                <ShieldCheck className="mr-2 h-4 w-4" />
                Sahkan Sekarang
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
