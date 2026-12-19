"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  Building2,
  Eye,
  Archive,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  usePaginatedDivisions,
  useDeleteDivision,
  useUpdateDivision,
  type Division,
} from "@/hooks/use-divisions";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useConfirmation } from "@/contexts/confirmation-context";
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
import { DivisionFormDialog } from "@/components/divisions/division-form-dialog";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";

export default function DivisionsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "archived">("all");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const {
    data: response,
    isLoading,
    isError,
    refetch,
  } = usePaginatedDivisions({
    status: statusFilter,
    search: debouncedSearch || undefined,
    page,
    pageSize,
  });

  const divisions = response?.data ?? [];
  const meta = response?.meta ?? {
    total: 0,
    page,
    pageSize,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const deleteMutation = useDeleteDivision();
  const updateMutation = useUpdateDivision();
  const { confirm } = useConfirmation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedDivision, setSelectedDivision] = useState<Division | null>(null);

  function handleEdit(division: Division) {
    setSelectedDivision(division);
    setDialogOpen(true);
  }

  function handleCreate() {
    setSelectedDivision(null);
    setDialogOpen(true);
  }

  async function handleToggleActive(division: Division) {
    const nextActive = !division.isActive;
    const confirmed = await confirm({
      title: nextActive
        ? `Aktifkan kembali "${division.name}"?`
        : `Arsipkan "${division.name}"?`,
      description: nextActive
        ? "Departemen akan kembali muncul pada pilihan aktif."
        : "Departemen akan diarsipkan tanpa menghapus riwayat laporan atau kepengurusan.",
      confirmLabel: nextActive ? "Aktifkan" : "Arsipkan",
      variant: nextActive ? "success" : "warning",
    });

    if (!confirmed) return;

    try {
      await updateMutation.mutateAsync({
        id: division.id,
        name: division.name,
        description: division.description ?? undefined,
        phoneNumber: division.phoneNumber ?? undefined,
        isActive: nextActive,
        defaultHasMembers: division.defaultHasMembers,
      });
      toast.success(
        nextActive ? "Divisi diaktifkan kembali" : "Divisi diarsipkan"
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal memperbarui status divisi"
      );
    }
  }

  async function handleDelete(division: Division) {
    const confirmed = await confirm({
      title: `Hapus divisi "${division.name}"?`,
      description:
        "Hanya divisi tanpa riwayat program, pengguna, deadline, atau kepengurusan yang dapat dihapus permanen.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });

    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync(division.id);
      toast.success("Divisi berhasil dihapus");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus divisi"
      );
    }
  }

  const hasFilter = Boolean(debouncedSearch) || statusFilter !== "all";

  return (
    <PageContent
      title="Departemen"
      description="Kelola Departemen/Asrama kerja di pondok"
      actions={
        <Button onClick={handleCreate} className="w-full sm:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Tambah Departemen
        </Button>
      }
    >
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Daftar Departemen/Asrama</CardTitle>
              <CardDescription>
                Semua Departemen/Asrama yang terdaftar di sistem
              </CardDescription>
            </div>
            {meta.total > 0 && (
              <Badge variant="outline" className="w-fit">
                {meta.total} departemen
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupAddon>
                <Search className="h-4 w-4" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari nama atau deskripsi..."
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

            <Select
              value={statusFilter}
              onValueChange={(value: "all" | "active" | "archived") => {
                setStatusFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Status Departemen" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="archived">Diarsipkan</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingState label="Memuat data departemen..." />
          ) : isError ? (
            <ErrorState
              title="Gagal memuat departemen"
              description="Terjadi kesalahan saat mengambil daftar departemen."
              onRetry={() => refetch()}
            />
          ) : divisions.length === 0 ? (
            <EmptyState
              icon={Building2}
              title={
                hasFilter
                  ? "Tidak ada departemen yang cocok"
                  : "Belum ada departemen"
              }
              description={
                hasFilter
                  ? "Coba ubah kata kunci pencarian atau filter status."
                  : "Tambahkan departemen atau asrama pertama untuk mulai membuat program kerja."
              }
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchInput("");
                      setStatusFilter("all");
                      setPage(1);
                    }}
                  >
                    Reset Filter
                  </Button>
                ) : (
                  <Button onClick={handleCreate}>
                    <Plus className="mr-2 h-4 w-4" />
                    Tambah Departemen
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="hidden lg:block overflow-x-auto">
                <Table className="min-w-[820px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14 text-center">No</TableHead>
                      <TableHead>Nama</TableHead>
                      <TableHead>Deskripsi</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-center">Program</TableHead>
                      <TableHead className="w-16 text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {divisions.map((division, index) => {
                      const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                      return (
                        <TableRow key={division.id}>
                          <TableCell className="text-center text-muted-foreground tabular-nums">
                            {rowNumber}
                          </TableCell>
                          <TableCell className="font-medium">
                            <div className="space-y-0.5">
                              <Link
                                href={`/dashboard/divisions/${division.id}`}
                                className="hover:underline"
                              >
                                {division.name}
                              </Link>
                              {division.phoneNumber && (
                                <div className="text-xs text-muted-foreground">
                                  {division.phoneNumber}
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground max-w-[360px]">
                            {division.description ? (
                              <p
                                className="line-clamp-2 break-words"
                                title={division.description}
                              >
                                {division.description}
                              </p>
                            ) : (
                              "-"
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex flex-col items-center gap-1">
                              <Badge
                                variant={division.isActive ? "default" : "secondary"}
                              >
                                {division.isActive ? "Aktif" : "Diarsipkan"}
                              </Badge>
                              {!division.defaultHasMembers && (
                                <span className="text-[11px] text-muted-foreground">
                                  Tanpa anggota
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant="outline">
                              {division._count?.programs ?? 0}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Menu aksi ${division.name}`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link
                                    href={`/dashboard/divisions/${division.id}`}
                                    className="flex items-center"
                                  >
                                    <Eye className="mr-2 h-4 w-4" />
                                    Detail
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleEdit(division)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleToggleActive(division)}
                                >
                                  {division.isActive ? (
                                    <>
                                      <Archive className="mr-2 h-4 w-4" />
                                      Arsipkan
                                    </>
                                  ) : (
                                    <>
                                      <RotateCcw className="mr-2 h-4 w-4" />
                                      Aktifkan Kembali
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDelete(division)}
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
                {divisions.map((division, index) => {
                  const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                  return (
                    <div
                      key={division.id}
                      className="rounded-lg border bg-card p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                              #{rowNumber}
                            </span>
                            <p className="text-base font-semibold leading-tight truncate">
                              {division.name}
                            </p>
                          </div>
                          {division.phoneNumber && (
                            <p className="text-xs text-muted-foreground">
                              {division.phoneNumber}
                            </p>
                          )}
                          {division.description && (
                            <p
                              className="text-sm text-muted-foreground line-clamp-2 break-words"
                              title={division.description}
                            >
                              {division.description}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 text-sm pt-1">
                            <Badge
                              variant={division.isActive ? "default" : "secondary"}
                            >
                              {division.isActive ? "Aktif" : "Diarsipkan"}
                            </Badge>
                            {!division.defaultHasMembers && (
                              <Badge variant="outline">Tanpa anggota</Badge>
                            )}
                            <Badge variant="outline">
                              {division._count?.programs ?? 0} program
                            </Badge>
                          </div>
                        </div>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Menu aksi ${division.name}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEdit(division)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleToggleActive(division)}
                            >
                              {division.isActive ? (
                                <>
                                  <Archive className="mr-2 h-4 w-4" />
                                  Arsipkan
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="mr-2 h-4 w-4" />
                                  Aktifkan Kembali
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDelete(division)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Hapus
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline" className="flex-1">
                          <Link href={`/dashboard/divisions/${division.id}`}>
                            Detail
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleEdit(division)}
                        >
                          Edit
                        </Button>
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
                itemLabel="departemen"
                className="mt-4"
              />
            </>
          )}
        </CardContent>
      </Card>

      <DivisionFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        division={selectedDivision}
      />
    </PageContent>
  );
}
