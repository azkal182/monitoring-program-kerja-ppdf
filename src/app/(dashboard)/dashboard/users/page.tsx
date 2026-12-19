"use client";

import { useState } from "react";
import {
  Plus,
  MoreHorizontal,
  Pencil,
  Trash2,
  Users,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";

import type { Role } from "@/generated/prisma/enums";
import { useDivisions } from "@/hooks/use-divisions";
import {
  usePaginatedUsers,
  useDeleteUser,
  type User,
} from "@/hooks/use-users";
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
import { UserFormDialog } from "@/components/users/user-form-dialog";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";

const roleLabels: Record<
  Role,
  { label: string; variant: "default" | "secondary" | "outline" }
> = {
  ADMIN: { label: "Admin", variant: "default" },
  KOORDINATOR: { label: "Koordinator", variant: "secondary" },
  ANGGOTA: { label: "Anggota", variant: "outline" },
};

export default function UsersPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [divisionFilter, setDivisionFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);

  const { data: divisions } = useDivisions();
  const {
    data: response,
    isLoading,
    isError,
    refetch,
  } = usePaginatedUsers({
    ...(roleFilter !== "all" && { role: roleFilter as Role }),
    ...(divisionFilter !== "all" && { divisionId: divisionFilter }),
    search: debouncedSearch || undefined,
    page,
    pageSize,
  });

  const users = response?.data ?? [];
  const meta = response?.meta ?? {
    total: 0,
    page,
    pageSize,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const deleteMutation = useDeleteUser();
  const { confirm } = useConfirmation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  function handleEdit(user: User) {
    setSelectedUser(user);
    setDialogOpen(true);
  }

  function handleCreate() {
    setSelectedUser(null);
    setDialogOpen(true);
  }

  async function handleDelete(user: User) {
    const confirmed = await confirm({
      title: `Hapus pengguna "${user.name}"?`,
      description: `Akun @${user.username} akan dihapus permanen dari sistem.`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });

    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync(user.id);
      toast.success("Pengguna berhasil dihapus");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal menghapus pengguna"
      );
    }
  }

  const hasFilter =
    Boolean(debouncedSearch) ||
    roleFilter !== "all" ||
    divisionFilter !== "all";

  return (
    <PageContent
      title="Pengguna"
      description="Kelola akun pengguna dan hak akses sistem"
      actions={
        <Button onClick={handleCreate} className="w-full sm:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Tambah Pengguna
        </Button>
      }
    >
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Daftar Pengguna</CardTitle>
              <CardDescription>
                Semua pengguna yang terdaftar di sistem
              </CardDescription>
            </div>
            {meta.total > 0 && (
              <Badge variant="outline" className="w-fit">
                {meta.total} pengguna
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupAddon>
                <Search className="h-4 w-4" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari nama atau username..."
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
              value={roleFilter}
              onValueChange={(value) => {
                setRoleFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="Semua Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Role</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
                <SelectItem value="KOORDINATOR">Koordinator</SelectItem>
                <SelectItem value="ANGGOTA">Anggota</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={divisionFilter}
              onValueChange={(value) => {
                setDivisionFilter(value);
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
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingState label="Memuat data pengguna..." />
          ) : isError ? (
            <ErrorState
              title="Gagal memuat pengguna"
              description="Terjadi kesalahan saat mengambil daftar pengguna."
              onRetry={() => refetch()}
            />
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title={
                hasFilter
                  ? "Tidak ada pengguna yang cocok"
                  : "Belum ada pengguna"
              }
              description={
                hasFilter
                  ? "Coba ubah pencarian, role, atau departemen."
                  : "Tambahkan pengguna pertama agar tim bisa mengakses sistem."
              }
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchInput("");
                      setRoleFilter("all");
                      setDivisionFilter("all");
                      setPage(1);
                    }}
                  >
                    Reset Filter
                  </Button>
                ) : (
                  <Button onClick={handleCreate}>
                    <Plus className="mr-2 h-4 w-4" />
                    Tambah Pengguna
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="hidden lg:block overflow-x-auto">
                <Table className="min-w-[780px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14 text-center">No</TableHead>
                      <TableHead>Nama</TableHead>
                      <TableHead>Username</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Departemen</TableHead>
                      <TableHead className="w-16 text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((user, index) => {
                      const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                      return (
                        <TableRow key={user.id}>
                          <TableCell className="text-center text-muted-foreground tabular-nums">
                            {rowNumber}
                          </TableCell>
                          <TableCell className="font-medium">{user.name}</TableCell>
                          <TableCell className="text-muted-foreground">
                            @{user.username}
                          </TableCell>
                          <TableCell>
                            <Badge variant={roleLabels[user.role].variant}>
                              {roleLabels[user.role].label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {user.division?.name || "-"}
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Menu aksi ${user.name}`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEdit(user)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleDelete(user)}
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
                {users.map((user, index) => {
                  const rowNumber = (meta.page - 1) * meta.pageSize + index + 1;
                  return (
                    <div
                      key={user.id}
                      className="rounded-lg border bg-card p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-muted-foreground tabular-nums">
                              #{rowNumber}
                            </span>
                            <p className="text-base font-semibold leading-tight truncate">
                              {user.name}
                            </p>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            @{user.username}
                          </p>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Menu aksi ${user.name}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEdit(user)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDelete(user)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Hapus
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                        <Badge variant={roleLabels[user.role].variant}>
                          {roleLabels[user.role].label}
                        </Badge>
                        <span className="text-muted-foreground">
                          {user.division?.name || "Tidak ada departemen"}
                        </span>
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
                itemLabel="pengguna"
                className="mt-4"
              />
            </>
          )}
        </CardContent>
      </Card>

      <UserFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        user={selectedUser}
      />
    </PageContent>
  );
}
