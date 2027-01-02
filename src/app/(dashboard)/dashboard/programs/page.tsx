"use client";

import { useState } from "react";
import {
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  ClipboardList,
  Clock,
  Camera,
  FileText,
  Filter,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "next-auth/react";

import type { ScheduleType } from "@/generated/prisma/enums";
import { useDivisions } from "@/hooks/use-divisions";
import {
  usePaginatedPrograms,
  useDeleteProgram,
  type Program,
} from "@/hooks/use-programs";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useConfirmation } from "@/contexts/confirmation-context";
import { formatDate, getDayName } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Badge } from "@/components/ui/badge";
import { ProgramFormDialog } from "@/components/programs/program-form-dialog";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";

const scheduleTypeLabels: Record<ScheduleType, string> = {
  DAILY: "Harian",
  WEEKLY: "Mingguan",
  MONTHLY: "Bulanan",
  CUSTOM: "Kustom",
  INCIDENTAL: "Insidental",
};

function formatDays(days: number[]): string {
  if (days.length === 0) return "-";
  if (days.length === 7) return "Setiap hari";
  if (days.length === 6 && !days.includes(0)) return "Senin - Sabtu";
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) {
    return "Senin - Jumat";
  }
  return days.map((d) => getDayName(d).slice(0, 3)).join(", ");
}

function formatScheduleDetail(program: Program): string {
  switch (program.scheduleType) {
    case "DAILY":
    case "WEEKLY":
      return formatDays(program.scheduleDays);
    case "MONTHLY":
      return program.scheduleMonthDays.length > 0
        ? `Tgl ${program.scheduleMonthDays.join(", ")}`
        : "Setiap bulan";
    case "CUSTOM":
      if (program.customDates.length === 0) return "Tanggal khusus";
      if (program.customDates.length <= 2) {
        return program.customDates.map((d) => formatDate(d)).join(", ");
      }
      return `${program.customDates.length} tanggal khusus`;
    default:
      return "-";
  }
}

export default function ProgramsPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>("all");
  const [selectedScheduleTypes, setSelectedScheduleTypes] = useState<
    ScheduleType[]
  >([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: divisions } = useDivisions();
  const {
    data: response,
    isLoading,
    isError,
    refetch,
  } = usePaginatedPrograms({
    ...(selectedDivisionId !== "all" && { divisionId: selectedDivisionId }),
    ...(selectedScheduleTypes.length > 0 && {
      scheduleTypes: selectedScheduleTypes,
    }),
    ...(statusFilter !== "all" && { isActive: statusFilter === "active" }),
    search: debouncedSearch || undefined,
    page,
    pageSize,
  });

  const programs = response?.data ?? [];
  const meta = response?.meta ?? {
    total: 0,
    page,
    pageSize,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const deleteMutation = useDeleteProgram();
  const { confirm } = useConfirmation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedProgram, setSelectedProgram] = useState<Program | null>(null);

  function handleEdit(program: Program) {
    setSelectedProgram(program);
    setDialogOpen(true);
  }

  function handleCreate() {
    setSelectedProgram(null);
    setDialogOpen(true);
  }

  async function handleDelete(program: Program) {
    const confirmed = await confirm({
      title: `Hapus program "${program.name}"?`,
      description:
        "Program yang sudah dihapus akan menghapus konfigurasi jadwal terkait.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });

    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync(program.id);
      toast.success("Program berhasil dihapus");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus program"
      );
    }
  }

  const hasFilter =
    Boolean(debouncedSearch) ||
    selectedDivisionId !== "all" ||
    selectedScheduleTypes.length > 0 ||
    statusFilter !== "all";

  return (
    <PageContent
      title="Program Kerja"
      description="Kelola program kerja setiap Departemen/Asrama"
      actions={
        <Button onClick={handleCreate} className="w-full sm:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Tambah Program
        </Button>
      }
    >
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Daftar Program</CardTitle>
              <CardDescription>
                Semua program kerja yang terdaftar di sistem
              </CardDescription>
            </div>
            {meta.total > 0 && (
              <Badge variant="outline" className="w-fit">
                {meta.total} program
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupAddon>
                <Search className="h-4 w-4" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari nama atau deskripsi program..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
              />
              {searchInput && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Hapus pencarian"
                    onClick={() => {
                      setSearchInput("");
                      setPage(1);
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            {isAdmin && (
              <Select
                value={selectedDivisionId}
                onValueChange={(value) => {
                  setSelectedDivisionId(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-56">
                  <SelectValue placeholder="Semua Departemen" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Departemen</SelectItem>
                  {divisions?.map((division) => (
                    <SelectItem key={division.id} value={division.id}>
                      {division.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full sm:w-auto justify-between">
                  <span className="flex items-center">
                    <Filter className="mr-2 h-4 w-4" />
                    Tipe Jadwal
                  </span>
                  {selectedScheduleTypes.length > 0 && (
                    <Badge
                      variant="secondary"
                      className="ml-2 rounded-sm px-1.5 font-normal"
                    >
                      {selectedScheduleTypes.length}
                    </Badge>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                {(Object.entries(scheduleTypeLabels) as [ScheduleType, string][]).map(
                  ([key, label]) => (
                    <DropdownMenuCheckboxItem
                      key={key}
                      checked={selectedScheduleTypes.includes(key)}
                      onSelect={(e) => e.preventDefault()}
                      onCheckedChange={(checked) => {
                        setSelectedScheduleTypes((prev) =>
                          checked
                            ? [...prev, key]
                            : prev.filter((t) => t !== key)
                        );
                        setPage(1);
                      }}
                    >
                      {label}
                    </DropdownMenuCheckboxItem>
                  )
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Select
              value={statusFilter}
              onValueChange={(value: "all" | "active" | "inactive") => {
                setStatusFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-36">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="inactive">Nonaktif</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingState label="Memuat data program..." />
          ) : isError ? (
            <ErrorState
              title="Gagal memuat program kerja"
              description="Terjadi kesalahan saat mengambil daftar program."
              onRetry={() => refetch()}
            />
          ) : programs.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title={
                hasFilter
                  ? "Tidak ada program yang cocok"
                  : "Belum ada program kerja"
              }
              description={
                hasFilter
                  ? "Coba ubah filter atau kata kunci pencarian."
                  : "Buat program kerja pertama untuk mulai menjadwalkan pelaporan."
              }
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchInput("");
                      setSelectedDivisionId("all");
                      setSelectedScheduleTypes([]);
                      setStatusFilter("all");
                      setPage(1);
                    }}
                  >
                    Reset Filter
                  </Button>
                ) : (
                  <Button onClick={handleCreate}>
                    <Plus className="mr-2 h-4 w-4" />
                    Tambah Program
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="hidden lg:block overflow-x-auto">
                <Table className="min-w-[960px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14 text-center">No</TableHead>
                      <TableHead className="w-[300px] max-w-[300px]">
                        Program
                      </TableHead>
                      <TableHead>Departemen</TableHead>
                      <TableHead>Tipe</TableHead>
                      <TableHead>Jadwal</TableHead>
                      <TableHead className="text-center">Bukti</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="w-16 text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {programs.map((program, index) => {
                      const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                      return (
                        <TableRow key={program.id}>
                          <TableCell className="text-center text-muted-foreground tabular-nums">
                            {rowNumber}
                          </TableCell>
                          <TableCell className="w-[300px] max-w-[300px]">
                            <div className="max-w-[300px]">
                              <div className="font-medium">{program.name}</div>
                              {program.description && (
                                <div className="text-sm text-muted-foreground line-clamp-1">
                                  {program.description}
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {program.division.name}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">
                              {scheduleTypeLabels[program.scheduleType]}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-sm">
                              <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{program.scheduleTime || "-"}</span>
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {formatScheduleDetail(program)}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1 text-sm">
                              {program.requirementType === "PHOTO" ? (
                                <Camera className="h-3.5 w-3.5 text-muted-foreground" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                              <span>
                                {program.minUploads}{" "}
                                {program.requirementType === "PHOTO"
                                  ? "foto"
                                  : "dokumen"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant={program.isActive ? "default" : "secondary"}
                            >
                              {program.isActive ? "Aktif" : "Nonaktif"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Menu aksi ${program.name}`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => handleEdit(program)}
                                >
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDelete(program)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Hapus
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="grid gap-3 lg:hidden">
                {programs.map((program, index) => {
                  const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                  return (
                    <div
                      key={program.id}
                      className="rounded-lg border bg-card p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                              #{rowNumber}
                            </span>
                            <p className="text-base font-semibold leading-tight truncate">
                              {program.name}
                            </p>
                          </div>
                          {program.description && (
                            <p className="text-sm text-muted-foreground line-clamp-2">
                              {program.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <Badge variant="outline">
                              {program.division.name}
                            </Badge>
                            <Badge variant="secondary">
                              {scheduleTypeLabels[program.scheduleType]}
                            </Badge>
                          </div>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Menu aksi ${program.name}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEdit(program)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDelete(program)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Hapus
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="mt-3 grid gap-2 text-sm text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4" />
                          <span>
                            {program.scheduleTime || "Tidak dijadwalkan"} •{" "}
                            {formatScheduleDetail(program)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {program.requirementType === "PHOTO" ? (
                            <Camera className="h-4 w-4" />
                          ) : (
                            <FileText className="h-4 w-4" />
                          )}
                          <span>
                            Minimal {program.minUploads}{" "}
                            {program.requirementType === "PHOTO"
                              ? "foto"
                              : "dokumen"}
                          </span>
                        </div>
                        <Badge
                          variant={program.isActive ? "default" : "secondary"}
                          className="w-fit"
                        >
                          {program.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>

              <DataPagination
                meta={meta}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
                itemLabel="program"
                className="mt-4"
              />
            </>
          )}
        </CardContent>
      </Card>

      <ProgramFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        program={selectedProgram}
      />
    </PageContent>
  );
}
