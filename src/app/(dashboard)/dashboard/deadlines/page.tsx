"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import {
  CalendarClock,
  Pencil,
  Trash2,
  Plus,
  Check,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  usePaginatedDeadlines,
  useDeleteDeadline,
  useMarkDeadlineDone,
  type Deadline,
} from "@/hooks/use-deadlines";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useConfirmation } from "@/contexts/confirmation-context";
import { useDivisions } from "@/hooks/use-divisions";
import { formatDate } from "@/lib/utils";
import { formatInJakarta, startOfJakartaDayUtc } from "@/lib/timezone";
import { Badge } from "@/components/ui/badge";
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
import { DeadlineFormDialog } from "@/components/deadlines/deadline-form-dialog";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";
import { MonthYearPicker } from "@/components/shared/date-picker";

function formatMonthKey(date: Date) {
  return formatInJakarta(date, "yyyy-MM");
}

function getDaysRemaining(dueDate: string, today: Date) {
  const due = startOfJakartaDayUtc(dueDate);
  const diffMs = due.getTime() - today.getTime();
  return Math.round(diffMs / 86400000);
}

function renderDeadlineBadge(daysRemaining: number) {
  if (daysRemaining < 0) {
    return <Badge variant="destructive">Lewat</Badge>;
  }
  if (daysRemaining === 0) {
    return <Badge variant="secondary">Hari ini</Badge>;
  }
  if (daysRemaining <= 3) {
    return <Badge variant="outline">H-{daysRemaining}</Badge>;
  }
  return <Badge variant="outline">H-{daysRemaining}</Badge>;
}

export default function DeadlinesPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const [month, setMonth] = useState(() => formatMonthKey(new Date()));
  const [divisionFilter, setDivisionFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "pending">("all");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const {
    data: response,
    isLoading,
    isError,
    refetch,
  } = usePaginatedDeadlines({
    month,
    divisionId:
      isAdmin && divisionFilter !== "all" ? divisionFilter : undefined,
    status: statusFilter,
    search: debouncedSearch || undefined,
    page,
    pageSize,
  });

  const deadlines = response?.data ?? [];
  const meta = response?.meta ?? {
    total: 0,
    page,
    pageSize,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const { data: divisions } = useDivisions();
  const deleteMutation = useDeleteDeadline();
  const markDoneMutation = useMarkDeadlineDone();
  const { confirm } = useConfirmation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedDeadline, setSelectedDeadline] = useState<Deadline | null>(null);

  const today = useMemo(() => startOfJakartaDayUtc(), []);

  function handleCreate() {
    setSelectedDeadline(null);
    setDialogOpen(true);
  }

  function handleEdit(deadline: Deadline) {
    setSelectedDeadline(deadline);
    setDialogOpen(true);
  }

  async function handleDone(deadline: Deadline) {
    const isDone = deadline.completed;
    const actionText = isDone
      ? "Membatalkan status selesai"
      : "Menandai selesai";

    const confirmed = await confirm({
      title: `${actionText} "${deadline.title}"?`,
      description: isDone
        ? "Deadline akan kembali berstatus belum selesai."
        : "Deadline akan ditandai sebagai selesai.",
      confirmLabel: "Ya, Lanjutkan",
      variant: isDone ? "danger" : "success",
    });

    if (!confirmed) return;

    try {
      await markDoneMutation.mutateAsync(deadline.id);
      toast.success(
        isDone ? "Status selesai dibatalkan" : "Deadline ditandai selesai"
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengupdate status"
      );
    }
  }

  async function handleDelete(deadline: Deadline) {
    const confirmed = await confirm({
      title: `Hapus deadline "${deadline.title}"?`,
      description: "Data deadline yang dihapus tidak dapat dikembalikan.",
      confirmLabel: "Hapus",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(deadline.id);
      toast.success("Deadline berhasil dihapus");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus deadline"
      );
    }
  }

  const hasFilter =
    Boolean(debouncedSearch) ||
    divisionFilter !== "all" ||
    statusFilter !== "all";

  return (
    <PageContent
      title="Deadline"
      description="Pantau target yang harus diselesaikan sebelum tanggal tertentu."
      actions={
        isAdmin ? (
          <Button onClick={handleCreate} className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Tambah Deadline
          </Button>
        ) : null
      }
    >
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Daftar Deadline Bulanan</CardTitle>
              <CardDescription>
                Filter deadline berdasarkan bulan, status, dan departemen.
              </CardDescription>
            </div>
            {meta.total > 0 && (
              <Badge variant="outline" className="w-fit">
                {meta.total} deadline
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <MonthYearPicker
              value={month}
              onChange={(nextMonth) => {
                setMonth(nextMonth);
                setPage(1);
              }}
            />

            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupAddon>
                <Search className="h-4 w-4" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari judul atau deskripsi..."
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
                value={divisionFilter}
                onValueChange={(value) => {
                  setDivisionFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-full sm:w-52">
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

            <Select
              value={statusFilter}
              onValueChange={(value: "all" | "completed" | "pending") => {
                setStatusFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="Semua Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="pending">Belum Selesai</SelectItem>
                <SelectItem value="completed">Selesai</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingState label="Memuat data deadline..." />
          ) : isError ? (
            <ErrorState
              title="Gagal memuat deadline"
              description="Terjadi kesalahan saat mengambil daftar deadline."
              onRetry={() => refetch()}
            />
          ) : deadlines.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title={
                hasFilter
                  ? "Tidak ada deadline yang cocok"
                  : "Belum ada deadline di bulan ini"
              }
              description={
                hasFilter
                  ? "Coba ubah filter atau kata kunci pencarian."
                  : "Target deadline bulanan yang ditambahkan akan tampil di sini."
              }
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchInput("");
                      setDivisionFilter("all");
                      setStatusFilter("all");
                      setPage(1);
                    }}
                  >
                    Reset Filter
                  </Button>
                ) : isAdmin ? (
                  <Button onClick={handleCreate}>
                    <Plus className="mr-2 h-4 w-4" />
                    Tambah Deadline
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="hidden lg:block overflow-x-auto">
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14 text-center">No</TableHead>
                      <TableHead>Informasi Deadline</TableHead>
                      <TableHead className="w-36">Tanggal</TableHead>
                      <TableHead className="w-28">Waktu</TableHead>
                      <TableHead className="w-28">Status</TableHead>
                      {isAdmin && (
                        <TableHead className="w-[140px] text-right">
                          Aksi
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deadlines.map((deadline, index) => {
                      const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                      const daysRemaining = getDaysRemaining(
                        deadline.dueDate,
                        today
                      );
                      return (
                        <TableRow key={deadline.id}>
                          <TableCell className="text-center text-muted-foreground tabular-nums">
                            {rowNumber}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1.5 py-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold">
                                  {deadline.title}
                                </span>
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] px-1.5 py-0 h-4"
                                >
                                  {deadline.customDivision ??
                                    deadline.division?.name ??
                                    "Umum"}
                                </Badge>
                              </div>
                              {deadline.description && (
                                <p
                                  className="text-sm text-muted-foreground line-clamp-2 max-w-[500px]"
                                  title={deadline.description}
                                >
                                  {deadline.description}
                                </p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-medium whitespace-nowrap">
                            {formatDate(deadline.dueDate)}
                          </TableCell>
                          <TableCell>
                            {deadline.completed ? (
                              <Badge variant="outline">Selesai</Badge>
                            ) : (
                              renderDeadlineBadge(daysRemaining)
                            )}
                          </TableCell>
                          <TableCell>
                            {deadline.completed ? (
                              <Badge variant="default">Selesai</Badge>
                            ) : (
                              <Badge variant="destructive">Belum</Badge>
                            )}
                          </TableCell>
                          {isAdmin && (
                            <TableCell>
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  onClick={() => handleEdit(deadline)}
                                  variant="outline"
                                  size="icon-sm"
                                  title="Edit"
                                  aria-label={`Edit ${deadline.title}`}
                                >
                                  <Pencil />
                                </Button>
                                <Button
                                  onClick={() => handleDelete(deadline)}
                                  variant="outline"
                                  size="icon-sm"
                                  className="text-destructive hover:text-destructive"
                                  title="Hapus"
                                  aria-label={`Hapus ${deadline.title}`}
                                >
                                  <Trash2 />
                                </Button>
                                <Button
                                  onClick={() => handleDone(deadline)}
                                  variant="outline"
                                  size="icon-sm"
                                  className="text-primary hover:text-primary"
                                  title={
                                    deadline.completed
                                      ? "Batal Selesai"
                                      : "Tandai Selesai"
                                  }
                                  aria-label={`Ubah status ${deadline.title}`}
                                >
                                  <Check />
                                </Button>
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="grid gap-3 lg:hidden">
                {deadlines.map((deadline, index) => {
                  const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                  const daysRemaining = getDaysRemaining(
                    deadline.dueDate,
                    today
                  );
                  return (
                    <div
                      key={deadline.id}
                      className="rounded-lg border bg-card p-4 shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 w-full">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="secondary"
                              className="shrink-0 tabular-nums"
                            >
                              #{rowNumber}
                            </Badge>
                            <span className="font-semibold capitalize leading-snug">
                              {deadline.title}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {formatDate(deadline.dueDate)} •{" "}
                            {deadline.customDivision ??
                              deadline.division?.name ??
                              "Umum"}
                          </p>
                          {deadline.description && (
                            <p
                              className="text-sm text-muted-foreground line-clamp-2 break-words"
                              title={deadline.description}
                            >
                              {deadline.description}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {!deadline.completed &&
                              renderDeadlineBadge(daysRemaining)}
                            {deadline.completed ? (
                              <Badge variant="default">Selesai</Badge>
                            ) : (
                              <Badge variant="destructive">Belum</Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-2 pt-2 border-t">
                          <Button
                            onClick={() => handleEdit(deadline)}
                            variant="outline"
                            size="sm"
                            className="flex-1"
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1.5" />
                            Edit
                          </Button>
                          <Button
                            onClick={() => handleDelete(deadline)}
                            variant="outline"
                            size="sm"
                            className="flex-1 text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                            Hapus
                          </Button>
                          <Button
                            onClick={() => handleDone(deadline)}
                            variant="outline"
                            size="sm"
                            className="flex-1 text-primary hover:text-primary"
                          >
                            <Check className="h-3.5 w-3.5 mr-1.5" />
                            {deadline.completed ? "Batal" : "Selesai"}
                          </Button>
                        </div>
                      )}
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
                itemLabel="deadline"
                className="mt-4"
              />
            </>
          )}
        </CardContent>
      </Card>

      <DeadlineFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        deadline={selectedDeadline}
      />
    </PageContent>
  );
}
