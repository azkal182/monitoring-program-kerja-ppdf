"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  X,
} from "lucide-react";

import { useTransferMember } from "@/hooks/use-management";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { cn } from "@/lib/utils";

export interface TransferMemberTarget {
  candidateId: string;
  nama: string;
  nis: string;
  currentCabinetId: string;
  currentCabinetName: string;
  status: "APPROVED" | "PENDING";
}

export interface TransferCabinetOption {
  id: string;
  name: string;
  hasMembers: boolean;
  approvedCount: number;
  memberQuota: number | null;
}

interface TransferMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  periodId: string;
  target: TransferMemberTarget | null;
  cabinets: TransferCabinetOption[];
}

export function TransferMemberDialog({
  open,
  onOpenChange,
  periodId,
  target,
  cabinets,
}: TransferMemberDialogProps) {
  const [targetCabinetId, setTargetCabinetId] = useState("");
  const [cabinetSearch, setCabinetSearch] = useState("");
  const [reason, setReason] = useState("");
  const [approveInTarget, setApproveInTarget] = useState(true);

  const transferMutation = useTransferMember();

  const eligibleCabinets = useMemo(() => {
    if (!target) return [];
    const q = cabinetSearch.trim().toLowerCase();
    return cabinets.filter(
      (c) =>
        c.hasMembers &&
        c.id !== target.currentCabinetId &&
        (!q || c.name.toLowerCase().includes(q))
    );
  }, [cabinets, target, cabinetSearch]);

  const selectedCabinet = useMemo(
    () => cabinets.find((c) => c.id === targetCabinetId) ?? null,
    [cabinets, targetCabinetId]
  );

  const isTargetAtOrOverQuota = Boolean(
    selectedCabinet?.memberQuota &&
      selectedCabinet.approvedCount >= selectedCabinet.memberQuota
  );

  function handleClose(nextOpen: boolean) {
    if (!nextOpen) {
      setTargetCabinetId("");
      setCabinetSearch("");
      setReason("");
      setApproveInTarget(true);
    }
    onOpenChange(nextOpen);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target || !targetCabinetId) return;

    try {
      const res = await transferMutation.mutateAsync({
        periodId,
        candidateId: target.candidateId,
        targetCabinetId,
        reason: reason.trim() || undefined,
        approveInTarget:
          target.status === "PENDING" ? approveInTarget : true,
      });

      if (res.mode === "PENDING_MOVE") {
        toast.success(
          `Usulan ${res.studentName} dipindahkan ke ${res.toCabinetName} (Menunggu)`
        );
      } else if (res.mode === "PENDING_TRANSFER_AND_APPROVE") {
        toast.success(
          `${res.studentName} dipindahkan & disetujui di ${res.toCabinetName}`
        );
      } else {
        toast.success(
          `${res.studentName} berhasil dipindahkan dari ${res.fromCabinetName} ke ${res.toCabinetName}`
        );
      }

      handleClose(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal memindahkan anggota ke kabinet tujuan"
      );
    }
  }

  if (!target) return null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-primary" />
            Pindahkan {target.status === "APPROVED" ? "Anggota" : "Kandidat"}
          </DialogTitle>
          <DialogDescription>
            {target.status === "APPROVED"
              ? "Mutasi langsung ke kabinet tujuan dalam 1 langkah. Riwayat keluar di kabinet lama dan masuk di kabinet baru tercatat otomatis."
              : "Pindahkan kandidat yang masih menunggu ke kabinet lain, baik sebagai usulan menunggu maupun langsung disetujui."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {/* Info Santri & Kabinet Asal */}
            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{target.nama}</p>
                  <p className="text-xs text-muted-foreground">
                    NIS: {target.nis}
                  </p>
                </div>
                {target.status === "APPROVED" ? (
                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-xs">
                    <CheckCircle2 className="mr-1 h-3 w-3" />
                    Anggota Aktif
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-xs">
                    <Clock className="mr-1 h-3 w-3" />
                    Menunggu
                  </Badge>
                )}
              </div>
              <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                Kabinet Asal:{" "}
                <span className="font-semibold text-foreground">
                  {target.currentCabinetName}
                </span>
              </p>
            </div>

            {/* Pilihan Mode untuk Kandidat PENDING */}
            {target.status === "PENDING" && (
              <div className="space-y-2">
                <Label>Mode Pemindahan</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setApproveInTarget(true)}
                    className={cn(
                      "rounded-lg border p-2.5 text-left text-xs transition-colors",
                      approveInTarget
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "hover:bg-muted/50"
                    )}
                  >
                    <p className="font-semibold text-foreground">
                      Pindah &amp; Langsung Setujui
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      Langsung ditetapkan sebagai anggota aktif di kabinet
                      tujuan
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setApproveInTarget(false)}
                    className={cn(
                      "rounded-lg border p-2.5 text-left text-xs transition-colors",
                      !approveInTarget
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "hover:bg-muted/50"
                    )}
                  >
                    <p className="font-semibold text-foreground">
                      Pindah sebagai Menunggu
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      Dipindahkan ke antrean usulan kabinet tujuan
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* Pilih Kabinet Tujuan (Autocomplete + Selected Pill) */}
            <div className="space-y-2">
              <Label>Kabinet Tujuan *</Label>

              {selectedCabinet ? (
                <div className="rounded-lg border-2 border-primary/50 bg-primary/5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {selectedCabinet.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="truncate">
                            {target.currentCabinetName}
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-primary" />
                          <span className="truncate font-medium text-primary">
                            {selectedCabinet.name}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[11px] tabular-nums",
                          isTargetAtOrOverQuota &&
                            "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                        )}
                      >
                        {selectedCabinet.approvedCount}
                        {selectedCabinet.memberQuota
                          ? ` / ${selectedCabinet.memberQuota}`
                          : " org"}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          setTargetCabinetId("");
                          setCabinetSearch("");
                        }}
                        title="Ganti kabinet tujuan"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Ketik nama kabinet tujuan..."
                      value={cabinetSearch}
                      onChange={(e) => setCabinetSearch(e.target.value)}
                      className="h-9 pl-8 text-sm"
                      autoComplete="off"
                    />
                  </div>

                  <div className="max-h-48 divide-y overflow-y-auto rounded-md border">
                    {eligibleCabinets.length === 0 ? (
                      <p className="p-3 text-center text-xs text-muted-foreground">
                        Tidak ada kabinet tujuan yang cocok.
                      </p>
                    ) : (
                      eligibleCabinets.map((cab) => {
                        const overQuota = Boolean(
                          cab.memberQuota &&
                            cab.approvedCount >= cab.memberQuota
                        );
                        return (
                          <button
                            key={cab.id}
                            type="button"
                            onClick={() => {
                              setTargetCabinetId(cab.id);
                              setCabinetSearch("");
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50"
                          >
                            <span className="min-w-0 flex-1 truncate">
                              {cab.name}
                            </span>
                            <Badge
                              variant="outline"
                              className={cn(
                                "shrink-0 text-[11px] tabular-nums",
                                overQuota &&
                                  "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                              )}
                            >
                              {cab.approvedCount}
                              {cab.memberQuota
                                ? ` / ${cab.memberQuota}`
                                : " org"}
                            </Badge>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {isTargetAtOrOverQuota && selectedCabinet && (
                <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50/70 p-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    <strong>{selectedCabinet.name}</strong> sudah mencapai atau
                    melebihi target kuota ({selectedCabinet.approvedCount}/
                    {selectedCabinet.memberQuota}). Pemindahan tetap
                    diperbolehkan.
                  </span>
                </div>
              )}
            </div>

            {/* Alasan / Catatan */}
            <div className="space-y-2">
              <Label htmlFor="transfer-reason">
                Catatan / Alasan Pemindahan{" "}
                <span className="font-normal text-muted-foreground">
                  (opsional)
                </span>
              </Label>
              <Textarea
                id="transfer-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Misal: Pemerataan kuota, hasil kesepakatan rapat konsolidasi, atau rotasi kebutuhan departemen..."
                rows={2}
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleClose(false)}
              disabled={transferMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={!targetCabinetId || transferMutation.isPending}
            >
              {transferMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              <ArrowRightLeft className="mr-2 h-4 w-4" />
              {target.status === "PENDING" && approveInTarget
                ? "Pindah & Setujui"
                : "Pindahkan Sekarang"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
