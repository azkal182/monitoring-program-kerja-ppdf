"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { format, parse } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  CalendarDays,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";

import type { Prisma } from "@/generated/prisma/client";
import { useConfirmation } from "@/contexts/confirmation-context";
import AgendaFormDialog from "@/components/agendas/agenda-form-dialog";
import KuartalFormDialog from "@/components/agendas/kuartal-form-dialog";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { useQuarter } from "@/hooks/quarter";
import {
  usePaginatedAgendas,
  useDeleteAgenda,
  useMarkAgendaDone,
} from "@/hooks/use-agenda";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { AgendaInput } from "@/lib/validations/agenda";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";

type AgendaRow = Prisma.AgendaGetPayload<Record<string, never>>;

const MONTHS = [
  { value: "all", label: "Semua Bulan" },
  { value: "01", label: "Januari" },
  { value: "02", label: "Februari" },
  { value: "03", label: "Maret" },
  { value: "04", label: "April" },
  { value: "05", label: "Mei" },
  { value: "06", label: "Juni" },
  { value: "07", label: "Juli" },
  { value: "08", label: "Agustus" },
  { value: "09", label: "September" },
  { value: "10", label: "Oktober" },
  { value: "11", label: "November" },
  { value: "12", label: "Desember" },
];

function formatAgendaDate(dateString: string): string {
  const parsed = parse(dateString, "yyyy-MM-dd", new Date());
  if (Number.isNaN(parsed.getTime())) return dateString;
  return format(parsed, "dd MMMM yyyy", { locale: idLocale });
}

export default function AgendasPage() {
  const { confirm } = useConfirmation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [agendaDialogOpen, setAgendaDialogOpen] = useState(false);
  const [selectedAgenda, setSelectedAgenda] = useState<
    (AgendaInput & { id: string }) | null
  >(null);

  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const { data: quarters } = useQuarter();

  const [selectedQuarterId, setSelectedQuarterId] = useState<string | undefined>();
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    String(new Date().getMonth() + 1).padStart(2, "0")
  );
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "pending">("all");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const currentQuarterId = selectedQuarterId ?? quarters?.[0]?.id ?? "all";
  const selectedQuarter = quarters?.find((q) => q.id === currentQuarterId);

  const {
    data: response,
    isLoading,
    isError,
    refetch,
  } = usePaginatedAgendas({
    quarterId: currentQuarterId !== "all" ? currentQuarterId : undefined,
    month: selectedMonth,
    status: statusFilter,
    search: debouncedSearch || undefined,
    page,
    pageSize,
  });

  const agendas = response?.data ?? [];
  const meta = response?.meta ?? {
    total: 0,
    page,
    pageSize,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const { mutate: deleteAgenda } = useDeleteAgenda();
  const { mutate: markAsDone } = useMarkAgendaDone();

  const handleDelete = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: `Hapus agenda "${name}"?`,
      description: "Data tidak dapat dikembalikan.",
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });

    if (!confirmed) return;

    deleteAgenda(id, {
      onSuccess: () => {
        toast.success(`Agenda "${name}" berhasil dihapus`);
      },
      onError: (err) => {
        toast.error(err instanceof Error ? err.message : "Gagal menghapus");
      },
    });
  };

  const handleDone = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: `Ubah status agenda "${name}"?`,
      description: "Status selesai/belum selesai akan diperbarui.",
      confirmLabel: "Ya, Lanjutkan",
      variant: "success",
    });

    if (!confirmed) return;

    markAsDone(id, {
      onSuccess: () => {
        toast.success(`Status agenda "${name}" diperbarui`);
      },
      onError: (err) => {
        toast.error(err instanceof Error ? err.message : "Gagal update");
      },
    });
  };

  const handleEdit = (agenda: AgendaRow) => {
    setSelectedAgenda({
      id: agenda.id,
      name: agenda.name,
      personResponsible: agenda.personResponsible,
      date: agenda.date,
      quarterId: agenda.quarterId,
    });
    setAgendaDialogOpen(true);
  };

  const hasFilter =
    Boolean(debouncedSearch) ||
    selectedMonth !== "all" ||
    statusFilter !== "all";

  return (
    <PageContent
      title="Agenda"
      description="Pantau agenda yang harus diselesaikan sesuai jadwal kuartal."
      actions={
        isAdmin ? (
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button
              variant="outline"
              className="flex-1 sm:flex-none"
              onClick={() => setDialogOpen(true)}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Kuartal
            </Button>
            <Button
              className="flex-1 sm:flex-none"
              onClick={() => {
                setSelectedAgenda(null);
                setAgendaDialogOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Agenda
            </Button>
          </div>
        ) : null
      }
    >
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Daftar Agenda</CardTitle>
              <CardDescription>
                Filter agenda berdasarkan kuartal, bulan, dan status.
              </CardDescription>
            </div>
            {meta.total > 0 && (
              <Badge variant="outline" className="w-fit">
                {meta.total} agenda
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupAddon>
                <Search className="h-4 w-4" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari agenda atau PJ umum..."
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
              value={currentQuarterId}
              onValueChange={(value) => {
                setSelectedQuarterId(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-52">
                <SelectValue placeholder="Pilih Kuartal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Kuartal</SelectItem>
                {quarters?.map((quarter) => (
                  <SelectItem key={quarter.id} value={quarter.id}>
                    {quarter.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedMonth}
              onValueChange={(value) => {
                setSelectedMonth(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Semua Bulan" />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((monthItem) => (
                  <SelectItem key={monthItem.value} value={monthItem.value}>
                    {monthItem.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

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
            <LoadingState label="Memuat data agenda..." />
          ) : isError ? (
            <ErrorState
              title="Gagal memuat agenda"
              description="Terjadi kesalahan saat mengambil daftar agenda."
              onRetry={() => refetch()}
            />
          ) : agendas.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title={
                hasFilter
                  ? "Tidak ada agenda yang cocok"
                  : "Belum ada agenda"
              }
              description={
                hasFilter
                  ? "Coba ubah filter kuartal, bulan, status, atau kata kunci."
                  : "Tambahkan kuartal dan agenda untuk memantau kegiatan."
              }
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchInput("");
                      setSelectedMonth("all");
                      setStatusFilter("all");
                      setPage(1);
                    }}
                  >
                    Reset Filter
                  </Button>
                ) : isAdmin ? (
                  <Button onClick={() => setAgendaDialogOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Tambah Agenda
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="hidden lg:block overflow-x-auto">
                <Table className="min-w-[820px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14 text-center">No</TableHead>
                      <TableHead>Agenda</TableHead>
                      <TableHead>PJ Umum</TableHead>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Status</TableHead>
                      {isAdmin && (
                        <TableHead className="w-[140px] text-right">
                          Aksi
                        </TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {agendas.map((agenda, index) => {
                      const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                      return (
                        <TableRow key={agenda.id}>
                          <TableCell className="text-center text-muted-foreground tabular-nums">
                            {rowNumber}
                          </TableCell>
                          <TableCell className="capitalize font-medium">
                            {agenda.name}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {agenda.personResponsible}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {formatAgendaDate(agenda.date)}
                          </TableCell>
                          <TableCell>
                            {agenda.completed ? (
                              <Badge variant="default">Selesai</Badge>
                            ) : (
                              <Badge variant="destructive">Belum</Badge>
                            )}
                          </TableCell>
                          {isAdmin && (
                            <TableCell>
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  onClick={() => handleEdit(agenda)}
                                  variant="outline"
                                  size="icon-sm"
                                  title="Edit"
                                  aria-label={`Edit ${agenda.name}`}
                                >
                                  <Pencil />
                                </Button>
                                <Button
                                  onClick={() =>
                                    handleDelete(agenda.id, agenda.name)
                                  }
                                  variant="outline"
                                  size="icon-sm"
                                  className="text-destructive hover:text-destructive"
                                  title="Hapus"
                                  aria-label={`Hapus ${agenda.name}`}
                                >
                                  <Trash2 />
                                </Button>
                                <Button
                                  onClick={() =>
                                    handleDone(agenda.id, agenda.name)
                                  }
                                  variant="outline"
                                  size="icon-sm"
                                  className="text-primary hover:text-primary"
                                  title={
                                    agenda.completed
                                      ? "Batal Selesai"
                                      : "Tandai Selesai"
                                  }
                                  aria-label={`Ubah status ${agenda.name}`}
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

              <div className="flex flex-col gap-3 lg:hidden">
                {agendas.map((agenda, index) => {
                  const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                  return (
                    <div
                      key={agenda.id}
                      className="rounded-xl border bg-card p-4 shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="secondary"
                            className="shrink-0 tabular-nums"
                          >
                            #{rowNumber}
                          </Badge>
                          <span className="font-semibold capitalize leading-snug">
                            {agenda.name}
                          </span>
                        </div>
                        {agenda.completed ? (
                          <Badge variant="default">Selesai</Badge>
                        ) : (
                          <Badge variant="destructive">Belum</Badge>
                        )}
                      </div>

                      <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 shrink-0" />
                          <span>{agenda.personResponsible}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 shrink-0" />
                          <span>{formatAgendaDate(agenda.date)}</span>
                        </div>
                      </div>

                      {isAdmin && (
                        <div className="flex items-center gap-2 pt-2 border-t">
                          <Button
                            onClick={() => handleEdit(agenda)}
                            variant="outline"
                            size="sm"
                            className="flex-1"
                          >
                            <Pencil className="h-3.5 w-3.5 mr-1.5" />
                            Edit
                          </Button>
                          <Button
                            onClick={() => handleDelete(agenda.id, agenda.name)}
                            variant="outline"
                            size="sm"
                            className="flex-1 text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                            Hapus
                          </Button>
                          <Button
                            onClick={() => handleDone(agenda.id, agenda.name)}
                            variant="outline"
                            size="sm"
                            className="flex-1 text-primary hover:text-primary"
                          >
                            <Check className="h-3.5 w-3.5 mr-1.5" />
                            {agenda.completed ? "Batal" : "Selesai"}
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
                itemLabel="agenda"
                className="mt-4"
              />
            </>
          )}
        </CardContent>
      </Card>

      <KuartalFormDialog open={dialogOpen} onOpenChange={setDialogOpen} />

      <AgendaFormDialog
        open={agendaDialogOpen}
        onOpenChange={(open) => {
          setAgendaDialogOpen(open);
          if (!open) {
            setSelectedAgenda(null);
          }
        }}
        quarter={selectedQuarter}
        agenda={selectedAgenda ?? undefined}
      />
    </PageContent>
  );
}
