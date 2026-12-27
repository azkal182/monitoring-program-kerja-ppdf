"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Loader2 } from "lucide-react";

import { useCreateManagementPeriod } from "@/hooks/use-management";
import { useDivisions } from "@/hooks/use-divisions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface CreatePeriodDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasPreviousPeriod: boolean;
  onCreated?: (periodId: string) => void;
}

export function CreatePeriodDialog({
  open,
  onOpenChange,
  hasPreviousPeriod,
  onCreated,
}: CreatePeriodDialogProps) {
  const createMutation = useCreateManagementPeriod();
  const { data: divisions } = useDivisions({ activeOnly: true });

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [copyFromPrevious, setCopyFromPrevious] = useState(true);
  const [selectedDivisionMap, setSelectedDivisionMap] = useState<
    Record<string, { included: boolean; hasMembers: boolean; quota: string }>
  >({});

  function getDivConfig(divisionId: string, defaultHasMembers: boolean) {
    return (
      selectedDivisionMap[divisionId] ?? {
        included: true,
        hasMembers: defaultHasMembers,
        quota: "",
      }
    );
  }

  function updateDivConfig(
    divisionId: string,
    defaultHasMembers: boolean,
    patch: Partial<{ included: boolean; hasMembers: boolean; quota: string }>
  ) {
    setSelectedDivisionMap((prev) => ({
      ...prev,
      [divisionId]: {
        ...getDivConfig(divisionId, defaultHasMembers),
        ...patch,
      },
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Nama periode minimal 2 karakter");
      return;
    }

    const customCabinets =
      !copyFromPrevious || !hasPreviousPeriod
        ? (divisions ?? [])
            .filter((d) => getDivConfig(d.id, d.defaultHasMembers).included)
            .map((d) => {
              const cfg = getDivConfig(d.id, d.defaultHasMembers);
              const parsedQuota = cfg.quota.trim() ? Number(cfg.quota) : null;
              return {
                divisionId: d.id,
                name: d.name,
                hasMembers: cfg.hasMembers,
                memberQuota:
                  parsedQuota && Number.isInteger(parsedQuota) && parsedQuota > 0
                    ? parsedQuota
                    : null,
              };
            })
        : undefined;

    try {
      const created = await createMutation.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        copyCabinetsFromActive: hasPreviousPeriod ? copyFromPrevious : false,
        cabinets: customCabinets,
      });
      toast.success("Periode baru berhasil dibuat dan langsung diaktifkan");
      setName("");
      setDescription("");
      setSelectedDivisionMap({});
      onOpenChange(false);
      onCreated?.(created.id);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal membuat periode baru"
      );
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setName("");
      setDescription("");
      setCopyFromPrevious(true);
      setSelectedDivisionMap({});
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <DialogTitle>Buat Periode Kepengurusan Baru</DialogTitle>
          <DialogDescription>
            Pengurus pada periode baru akan dipilih ulang dari awal.
          </DialogDescription>
        </DialogHeader>

        <form
          id="create-period-form"
          onSubmit={handleSubmit}
          className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1"
        >
          {hasPreviousPeriod && (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">
                Periode baru dimulai pada tahap <strong>Konsolidasi</strong>.
                Jika saat ini ada periode yang sedang operasional, operasional
                periode lama tetap berjalan hingga periode baru disahkan dan
                resmi dimulai operasionalnya.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="period-name">Nama Periode</Label>
            <Input
              id="period-name"
              placeholder="Contoh: Periode 2026-2027 / 1447-1448 H"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="period-description">Keterangan (Opsional)</Label>
            <Textarea
              id="period-description"
              rows={2}
              placeholder="Catatan singkat periode kepengurusan..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {hasPreviousPeriod && (
            <div className="flex items-start gap-3 rounded-lg border p-3">
              <Checkbox
                id="copy-cabinets"
                checked={copyFromPrevious}
                onCheckedChange={(checked) =>
                  setCopyFromPrevious(Boolean(checked))
                }
              />
              <div className="space-y-0.5">
                <Label
                  htmlFor="copy-cabinets"
                  className="cursor-pointer text-sm font-medium"
                >
                  Salin daftar kabinet dari periode aktif sebelumnya
                </Label>
                <p className="text-xs text-muted-foreground">
                  Hanya daftar kabinet dan pengaturannya yang disalin. Ketua
                  Pondok, Ketua Kabinet, dan Anggota tetap kosong.
                </p>
              </div>
            </div>
          )}

          {(!hasPreviousPeriod || !copyFromPrevious) && (
            <div className="space-y-2">
              <Label className="text-sm">
                Pilih Departemen/Kabinet untuk Periode Ini
              </Label>
              {!divisions?.length ? (
                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  Belum ada departemen aktif. Anda dapat menambahkan kabinet
                  setelah periode dibuat.
                </p>
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto rounded-md border p-2">
                  {divisions.map((div) => {
                    const cfg = getDivConfig(div.id, div.defaultHasMembers);
                    return (
                      <div
                        key={div.id}
                        className="flex flex-col gap-2 rounded-md border p-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-2.5">
                          <Checkbox
                            checked={cfg.included}
                            onCheckedChange={(checked) =>
                              updateDivConfig(div.id, div.defaultHasMembers, {
                                included: Boolean(checked),
                              })
                            }
                          />
                          <span className="text-sm font-medium">
                            {div.name}
                          </span>
                        </div>

                        {cfg.included && (
                          <div className="flex items-center gap-3 pl-6 sm:pl-0">
                            <div className="flex items-center gap-1.5">
                              <Switch
                                checked={cfg.hasMembers}
                                onCheckedChange={(checked) =>
                                  updateDivConfig(
                                    div.id,
                                    div.defaultHasMembers,
                                    { hasMembers: checked }
                                  )
                                }
                              />
                              <span className="text-xs text-muted-foreground">
                                Punya anggota
                              </span>
                            </div>
                            {cfg.hasMembers && (
                              <Input
                                type="number"
                                min={1}
                                placeholder="Kuota"
                                className="h-7 w-20 text-xs"
                                value={cfg.quota}
                                onChange={(e) =>
                                  updateDivConfig(
                                    div.id,
                                    div.defaultHasMembers,
                                    { quota: e.target.value }
                                  )
                                }
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </form>

        <DialogFooter className="shrink-0 border-t pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="create-period-form"
            disabled={createMutation.isPending}
          >
            {createMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Membuat...
              </>
            ) : (
              "Buat & Aktifkan Periode"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
