export interface SidafaStudent {
  idSantri: string;
  nis: string;
  nama: string;
  alamat: string;
  status: "aktif" | "nonaktif";
  boyong: boolean;
}

export interface SidafaPagination {
  total_records: number;
  current_page: number;
  total_pages: number;
  next_page: number | null;
  prev_page: number | null;
}

export interface SidafaFilteredPagination {
  current_page: number;
  next_page: number | null;
  prev_page: number | null;
  total_active_records_raw: number;
  scanned_complete: boolean;
}

export interface SidafaStudentListResponse {
  success: boolean;
  message: string;
  data: SidafaStudent[];
  pagination: SidafaPagination;
}

export interface SidafaStudentDetailResponse {
  success: boolean;
  message: string;
  data: SidafaStudent;
}

export class SidafaApiError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "SidafaApiError";
    this.statusCode = statusCode;
  }
}

function getSidafaConfig() {
  const baseUrl = (
    process.env.SIDAFA_API_BASE_URL ||
    "https://sidafa-go-api.amtsilatipusat.com/api/v1"
  ).replace(/\/$/, "");
  const apiKey = process.env.SIDAFA_API_KEY?.trim();

  if (!apiKey) {
    throw new SidafaApiError(
      "SIDAFA_API_KEY belum dikonfigurasi pada environment server",
      503
    );
  }

  return { baseUrl, apiKey };
}

const SIDAFA_CACHE_TTL_MS = 30_000;
const SIDAFA_CACHE_MAX_ENTRIES = 200;
const externalStudentsCache = new Map<
  string,
  { expiresAt: number; value: SidafaStudentListResponse }
>();

function getCachedStudents(key: string): SidafaStudentListResponse | null {
  const entry = externalStudentsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    externalStudentsCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCachedStudents(key: string, value: SidafaStudentListResponse) {
  if (externalStudentsCache.size >= SIDAFA_CACHE_MAX_ENTRIES) {
    const oldestKey = externalStudentsCache.keys().next().value;
    if (oldestKey !== undefined) {
      externalStudentsCache.delete(oldestKey);
    }
  }
  externalStudentsCache.set(key, {
    expiresAt: Date.now() + SIDAFA_CACHE_TTL_MS,
    value,
  });
}

async function sidafaFetch<T>(
  path: string,
  timeoutMs = 12000,
  externalSignal?: AbortSignal
): Promise<T> {
  const { baseUrl, apiKey } = getSidafaConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);

  const onExternalAbort = () => controller.abort("aborted");
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new SidafaApiError("Permintaan dibatalkan", 499);
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "GET",
      headers: {
        "X-API-Key": apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    const body = await response.json().catch(() => null);

    if (!response.ok) {
      const errorMessage =
        (body && typeof body.message === "string" && body.message) ||
        `Gagal mengambil data dari API SIDAFA (${response.status})`;
      throw new SidafaApiError(errorMessage, response.status);
    }

    return body as T;
  } catch (error) {
    if (error instanceof SidafaApiError) {
      throw error;
    }
    if (externalSignal?.aborted) {
      throw new SidafaApiError("Permintaan dibatalkan", 499);
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new SidafaApiError(
        "Koneksi ke API SIDAFA timeout. Silakan coba lagi.",
        504
      );
    }
    throw new SidafaApiError(
      "Tidak dapat terhubung ke layanan API SIDAFA",
      503
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function searchExternalStudents(params: {
  search?: string;
  status?: "aktif" | "nonaktif";
  page?: number;
  limit?: number;
  signal?: AbortSignal;
}): Promise<SidafaStudentListResponse> {
  const query = new URLSearchParams();
  const normalizedSearch = params.search?.trim() ?? "";
  if (normalizedSearch) {
    query.set("search", normalizedSearch);
  }
  if (params.status) {
    query.set("status", params.status);
  }
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 20)));
  query.set("page", String(page));
  query.set("limit", String(limit));

  const queryString = query.toString();
  const cached = getCachedStudents(queryString);
  if (cached) {
    return cached;
  }

  const res = await sidafaFetch<SidafaStudentListResponse>(
    `/external/students?${queryString}`,
    12000,
    params.signal
  );
  setCachedStudents(queryString, res);
  return res;
}

/**
 * Fetch only truly active students (status === "aktif" && boyong === false)
 * by querying SIDAFA with status="aktif" in chunks of 100 and filtering out boyong=true.
 */
export async function searchActiveNonBoyongStudents(params: {
  search?: string;
  page?: number;
  limit?: number;
  signal?: AbortSignal;
}): Promise<{
  success: boolean;
  message: string;
  data: SidafaStudent[];
  pagination: SidafaFilteredPagination;
}> {
  const page = Math.min(50, Math.max(1, Math.floor(params.page ?? 1)));
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 15)));
  const startIndex = (page - 1) * limit;
  const targetNeeded = startIndex + limit + 1; // +1 to detect hasNext
  const maxUpstreamPages = 20;

  const firstBatch = await searchExternalStudents({
    search: params.search,
    status: "aktif",
    page: 1,
    limit: 100,
    signal: params.signal,
  });

  const filtered: SidafaStudent[] = firstBatch.data.filter(
    (s) => s.status === "aktif" && !s.boyong
  );

  const totalPages = firstBatch.pagination.total_pages || 1;
  let nextUpstreamPage = 2;
  const pageLimitCap = Math.min(totalPages, maxUpstreamPages);

  while (filtered.length < targetNeeded && nextUpstreamPage <= pageLimitCap) {
    if (params.signal?.aborted) {
      throw new SidafaApiError("Permintaan dibatalkan", 499);
    }

    const batchPages: number[] = [];
    for (
      let i = 0;
      i < 4 && nextUpstreamPage <= pageLimitCap;
      i++, nextUpstreamPage++
    ) {
      batchPages.push(nextUpstreamPage);
    }

    const batchResponses = await Promise.all(
      batchPages.map((p) =>
        searchExternalStudents({
          search: params.search,
          status: "aktif",
          page: p,
          limit: 100,
          signal: params.signal,
        })
      )
    );

    for (const res of batchResponses) {
      for (const student of res.data) {
        if (student.status === "aktif" && !student.boyong) {
          filtered.push(student);
        }
      }
    }
  }

  const pageData = filtered.slice(startIndex, startIndex + limit);
  const scannedComplete = nextUpstreamPage > totalPages;
  const hasNext =
    filtered.length > startIndex + limit ||
    (!scannedComplete && pageData.length === limit);

  return {
    success: firstBatch.success,
    message: firstBatch.message,
    data: pageData,
    pagination: {
      current_page: page,
      next_page: hasNext ? page + 1 : null,
      prev_page: page > 1 ? page - 1 : null,
      total_active_records_raw: firstBatch.pagination.total_records,
      scanned_complete: scannedComplete,
    },
  };
}

export async function getExternalStudentById(
  idSantri: string
): Promise<SidafaStudent> {
  const trimmed = idSantri.trim();
  if (!trimmed) {
    throw new SidafaApiError("idSantri wajib diisi", 400);
  }

  const res = await sidafaFetch<SidafaStudentDetailResponse>(
    `/external/students/${encodeURIComponent(trimmed)}`
  );

  if (!res?.data) {
    throw new SidafaApiError("Data santri tidak ditemukan di SIDAFA", 404);
  }

  return res.data;
}

export async function findExternalStudentByNis(
  nis: string
): Promise<SidafaStudent> {
  const trimmed = nis.trim();
  if (!trimmed) {
    throw new SidafaApiError("NIS wajib diisi", 400);
  }

  const normalizedTarget = trimmed.toLowerCase();
  const query = new URLSearchParams({
    search: trimmed,
    page: "1",
    limit: "50",
  });

  // Query live (uncached) so status aktif/boyong is always fresh during nomination
  const res = await sidafaFetch<SidafaStudentListResponse>(
    `/external/students?${query.toString()}`
  );

  const exactMatch = (res?.data ?? []).find(
    (s) => s.nis?.trim().toLowerCase() === normalizedTarget
  );

  if (!exactMatch) {
    throw new SidafaApiError(
      `Santri dengan NIS ${trimmed} tidak ditemukan di SIDAFA`,
      404
    );
  }

  return exactMatch;
}
