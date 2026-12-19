"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, UserMinus } from "lucide-react";

import {
  useMidtermExit,
  type OfficerPositionType,
} from "@/hooks/use-management";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface MidtermExitTarget {
  positionType: OfficerPositionType;
  officerName: string;
  positionLabel: string;
  cabinetId?: string;
  candidateId?: string;
}

interface MidtermExitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  periodId: string;
  target: MidtermExitTarget | null;
}

const PRESET_REASONS = [
  "Boyong dari pondok",
  "Mengundurkan diri",
  "Mutasi / pergantian tugas",
  "Evaluasi kepengurusan",
];

export function MidtermExitDialog({
  open,
  onOpenChange,
  periodId,
  target,
}: MidtermExitDialogProps) {
  const exitMutation = useMidtermExit();
  const [reason, setReason] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;

    const trimmed = reason.trim();
    if (trimmed.length < 2) {
      toast.error("Alasan keluar wajib diisi (minimal 2 karakter)");
      return;
    }

    try {
      await exitMutation.mutateAsync({
        periodId,
        positionType: target.positionType,
        cabinetId: target.cabinetId,
        candidateId: target.candidateId,
        exitReason: trimmed,
      });
      toast.success(
        `${target.officerName} dicatat keluar dari ${target.positionLabel}`
      );
      setReason("");
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mencatat pengurus keluar"
      );
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setReason("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <UserMinus className="h-5 w-5" />
            Catat Pengurus Keluar
          </DialogTitle>
          <DialogDescription>
            <strong>{target?.officerName}</strong> akan dilepas dari daftar
            pengurus aktif ({target?.positionLabel}), namun rekam jejaknya tetap
            tersimpan di Riwayat Pengurus periode ini.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">
              Pilih Alasan Cepat:
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={reason === preset ? "default" : "outline"}
                  className="h-7 text-xs"
                  onClick={() => setReason(preset)}
                >
                  {preset}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="exit-reason">Alasan / Keterangan Keluar</Label>
            <Textarea
              id="exit-reason"
              rows={3}
              placeholder="Tuliskan alasan keluar atau keterangan penggantian..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={exitMutation.isPending}
            >
              {exitMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                "Simpan Pengurus Keluar"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
