"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { Calendar, Search, X } from "lucide-react";

import { formatDate, getJakartaDayName } from "@/lib/utils";
import { getJakartaDateKey } from "@/lib/timezone";
import { useDivisions } from "@/hooks/use-divisions";
import { usePaginatedSchedules } from "@/hooks/use-schedules";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { ScheduleTable } from "@/components/dashboard/schedule-table";
import { ScheduleCards } from "@/components/dashboard/schedule-cards";
import { PageContent } from "@/components/dashboard/page-content";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/dashboard/page-state";
import { DataPagination } from "@/components/shared/data-pagination";
import { DatePicker } from "@/components/shared/date-picker";

export default function SchedulesPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const todayKey = getJakartaDateKey(new Date());

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [selectedDivisionId, setSelectedDivisionId] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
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
  } = usePaginatedSchedules({
    date: selectedDate,
    divisionId:
      isAdmin && selectedDivisionId !== "all" ? selectedDivisionId : undefined,
    status: statusFilter,
    search: debouncedSearch || undefined,
    page,
    pageSize,
  });

  const schedules = response?.data ?? [];
  const meta = response?.meta ?? {
    total: 0,
    page,
    pageSize,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };

  const hasFilter =
    Boolean(debouncedSearch) ||
    selectedDivisionId !== "all" ||
    statusFilter !== "all";
  const startIndex = (meta.page - 1) * meta.pageSize + 1;

  return (
    <PageContent
      title="Jadwal Harian"
      description={`${formatDate(selectedDate)} (${getJakartaDayName(selectedDate)})`}
      actions={
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          <DatePicker
            value={selectedDate}
            onChange={(nextDate) => {
              setSelectedDate(nextDate);
              setPage(1);
            }}
            className="flex-1 sm:w-52 sm:flex-none"
          />
          {selectedDate !== todayKey && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedDate(todayKey);
                setPage(1);
              }}
            >
              Hari Ini
            </Button>
          )}
        </div>
      }
    >
      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Daftar Jadwal Program</CardTitle>
              <CardDescription>
                Pantau status pelaporan program kerja pada tanggal terpilih
              </CardDescription>
            </div>
            {meta.total > 0 && (
              <Badge variant="outline" className="w-fit">
                {meta.total} jadwal
              </Badge>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <InputGroup className="w-full sm:max-w-xs">
              <InputGroupAddon>
                <Search className="h-4 w-4" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Cari nama program atau departemen..."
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

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Semua Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Status</SelectItem>
                <SelectItem value="PENDING">Belum dimulai</SelectItem>
                <SelectItem value="DRAFT">Sedang berjalan</SelectItem>
                <SelectItem value="COMPLETED">Selesai</SelectItem>
                <SelectItem value="COMPLETED_WITH_ISSUE">Kendala</SelectItem>
                <SelectItem value="NOT_EXECUTED">Tidak terlaksana</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingState label="Memuat jadwal harian..." />
          ) : isError ? (
            <ErrorState
              title="Gagal memuat jadwal"
              description="Terjadi kesalahan saat mengambil daftar jadwal."
              onRetry={() => refetch()}
            />
          ) : schedules.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title={
                hasFilter
                  ? "Tidak ada jadwal yang cocok"
                  : "Tidak ada jadwal pada tanggal ini"
              }
              description={
                hasFilter
                  ? "Coba ubah filter status, departemen, atau kata kunci pencarian."
                  : "Jadwal akan ter-generate otomatis sesuai program yang aktif."
              }
              action={
                hasFilter ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchInput("");
                      setSelectedDivisionId("all");
                      setStatusFilter("all");
                      setPage(1);
                    }}
                  >
                    Reset Filter
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="hidden lg:block">
                <ScheduleTable schedules={schedules} startIndex={startIndex} />
              </div>
              <div className="lg:hidden">
                <ScheduleCards schedules={schedules} startIndex={startIndex} />
              </div>
              <DataPagination
                meta={meta}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
                itemLabel="jadwal"
                className="mt-4"
              />
            </>
          )}
        </CardContent>
      </Card>
    </PageContent>
  );
}
