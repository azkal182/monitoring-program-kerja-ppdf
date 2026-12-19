"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import {
  useAddPeriodCabinet,
  useUpdatePeriodCabinet,
  type PeriodCabinetDetail,
} from "@/hooks/use-management";
import { useDivisions } from "@/hooks/use-divisions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface CabinetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  periodId: string;
  existingDivisionIds: string[];
  cabinet?: PeriodCabinetDetail | null;
}

export function CabinetFormDialog({
  open,
  onOpenChange,
  periodId,
  existingDivisionIds,
  cabinet,
}: CabinetFormDialogProps) {
  const isEditing = Boolean(cabinet);
  const { data: divisions } = useDivisions({ activeOnly: true });
  const addMutation = useAddPeriodCabinet();
  const updateMutation = useUpdatePeriodCabinet();

  const [sourceTab, setSourceTab] = useState<"existing" | "new">("existing");
  const [selectedDivisionId, setSelectedDivisionId] = useState("");
  const [newDivisionName, setNewDivisionName] = useState("");
  const [newDivisionDesc, setNewDivisionDesc] = useState("");
  const [cabinetName, setCabinetName] = useState("");
  const [hasMembers, setHasMembers] = useState(true);
  const [memberQuota, setMemberQuota] = useState("");

  const availableDivisions = (divisions ?? []).filter(
    (d) => !existingDivisionIds.includes(d.id)
  );

  useEffect(() => {
    if (cabinet) {
      setCabinetName(cabinet.name);
      setHasMembers(cabinet.hasMembers);
      setMemberQuota(cabinet.memberQuota ? String(cabinet.memberQuota) : "");
    } else {
      setSourceTab(availableDivisions.length > 0 ? "existing" : "new");
      setSelectedDivisionId("");
      setNewDivisionName("");
      setNewDivisionDesc("");
      setCabinetName("");
      setHasMembers(true);
      setMemberQuota("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cabinet, open]);

  function handleDivisionChange(divId: string) {
    setSelectedDivisionId(divId);
    const found = availableDivisions.find((d) => d.id === divId);
    if (found) {
      setCabinetName(found.name);
      setHasMembers(found.defaultHasMembers);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsedQuota = memberQuota.trim() ? Number(memberQuota) : null;
    if (
      parsedQuota !== null &&
      (!Number.isInteger(parsedQuota) || parsedQuota < 1)
    ) {
      toast.error("Kuota anggota harus berupa angka positif");
      return;
    }

    try {
      if (isEditing && cabinet) {
        await updateMutation.mutateAsync({
          cabinetId: cabinet.id,
          name: cabinetName.trim() || cabinet.name,
          hasMembers,
          memberQuota: hasMembers ? parsedQuota : null,
        });
        toast.success("Pengaturan kabinet berhasil diperbarui");
      } else if (sourceTab === "existing") {
        if (!selectedDivisionId) {
          toast.error("Pilih departemen yang akan ditambahkan");
          return;
        }
        await addMutation.mutateAsync({
          periodId,
          divisionId: selectedDivisionId,
          name: cabinetName.trim() || undefined,
          hasMembers,
          memberQuota: hasMembers ? parsedQuota : null,
        });
        toast.success("Kabinet berhasil ditambahkan ke periode ini");
      } else {
        if (newDivisionName.trim().length < 2) {
          toast.error("Nama kabinet/departemen minimal 2 karakter");
          return;
        }
        await addMutation.mutateAsync({
          periodId,
          newDivision: {
            name: newDivisionName.trim(),
            description: newDivisionDesc.trim() || undefined,
          },
          name: cabinetName.trim() || newDivisionName.trim(),
          hasMembers,
          memberQuota: hasMembers ? parsedQuota : null,
        });
        toast.success("Departemen & kabinet baru berhasil ditambahkan");
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menyimpan kabinet"
      );
    }
  }

  const isPending = addMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Kabinet Periode" : "Tambah Kabinet ke Periode"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Atur nama tampilan, kepemilikan anggota, dan kuota kabinet."
              : "Pilih departemen yang sudah ada atau buat departemen/kabinet baru."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isEditing && (
            <Tabs
              value={sourceTab}
              onValueChange={(v) => setSourceTab(v as "existing" | "new")}
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="existing">Departemen Ada</TabsTrigger>
                <TabsTrigger value="new">Buat Baru</TabsTrigger>
              </TabsList>

              <TabsContent value="existing" className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <Label>Pilih Departemen</Label>
                  {availableDivisions.length === 0 ? (
                    <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                      Semua departemen aktif sudah terdaftar pada periode ini.
                      Gunakan tab &ldquo;Buat Baru&rdquo; untuk membuat kabinet
                      baru.
                    </p>
                  ) : (
                    <Select
                      value={selectedDivisionId}
                      onValueChange={handleDivisionChange}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih departemen..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableDivisions.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="new" className="mt-3 space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-div-name">Nama Departemen / Kabinet</Label>
                  <Input
                    id="new-div-name"
                    placeholder="Contoh: Kabinet Keamanan"
                    value={newDivisionName}
                    onChange={(e) => setNewDivisionName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-div-desc">Deskripsi (Opsional)</Label>
                  <Input
                    id="new-div-desc"
                    placeholder="Deskripsi singkat tugas kabinet"
                    value={newDivisionDesc}
                    onChange={(e) => setNewDivisionDesc(e.target.value)}
                  />
                </div>
              </TabsContent>
            </Tabs>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="cabinet-display-name">
              Nama Kabinet di Periode Ini
            </Label>
            <Input
              id="cabinet-display-name"
              placeholder="Nama kabinet (opsional, default ikut nama departemen)"
              value={cabinetName}
              onChange={(e) => setCabinetName(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="space-y-0.5">
              <Label className="text-sm font-medium">Memiliki Anggota</Label>
              <p className="text-xs text-muted-foreground">
                Nonaktifkan jika kabinet ini tidak punya anggota (hanya Ketua)
              </p>
            </div>
            <Switch checked={hasMembers} onCheckedChange={setHasMembers} />
          </div>

          {hasMembers && (
            <div className="space-y-1.5">
              <Label htmlFor="cabinet-quota">
                Target / Kuota Anggota (Opsional)
              </Label>
              <Input
                id="cabinet-quota"
                type="number"
                min={1}
                placeholder="Contoh: 8 (membantu panduan saat rapat konsolidasi)"
                value={memberQuota}
                onChange={(e) => setMemberQuota(e.target.value)}
              />
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : isEditing ? (
                "Simpan Perubahan"
              ) : (
                "Tambahkan Kabinet"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
