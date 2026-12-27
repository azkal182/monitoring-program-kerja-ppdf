export interface SidafaStudent {
  idSantri: string;
  nis: string;
  nama: string;
  alamat: string;
  status: "aktif" | "nonaktif";
  boyong: boolean;
  asramaNama?: string | null;
  kamarNama?: string | null;
  programNama?: string | null;
  subProgramNama?: string | null;
  label?: string | null;
}

export interface MahadayaStudentRaw {
  id_anggota: string;
  nis: string;
  nama_lengkap: string;
  jenis_kelamin?: string;
  kode_group?: string;
  asrama_id?: number | null;
  asrama_nama?: string | null;
  kamar_id?: number | null;
  kamar_nama?: string | null;
  program_id?: string | null;
  program_nama?: string | null;
  sub_program_id?: string | null;
  sub_program_nama?: string | null;
  kabupaten?: string | null;
  provinsi?: string | null;
  label?: string | null;
}

export interface MahadayaAutocompleteResponse {
  success: boolean;
  message?: string;
  data: MahadayaStudentRaw[];
  meta?: {
    count: number;
    limit: number;
    query: string;
    allowed_kode_groups?: string[];
  };
  request_id?: string;
}

export interface SidafaAutocompleteMeta {
  count: number;
  limit: number;
  query: string;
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
    "https://mahadaya.amtsilatipusat.com/api/v1"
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

function mapRawStudent(raw: MahadayaStudentRaw): SidafaStudent {
  const locationParts = [raw.kabupaten?.trim(), raw.provinsi?.trim()].filter(
    Boolean
  );
  const dormParts = [raw.asrama_nama?.trim(), raw.kamar_nama?.trim()].filter(
    Boolean
  );
  const alamat =
    locationParts.length > 0
      ? locationParts.join(", ")
      : dormParts.join(" / ");

  return {
    idSantri: (raw.id_anggota ?? "").trim(),
    nis: (raw.nis ?? "").trim(),
    nama: (raw.nama_lengkap ?? "").trim(),
    alamat,
    status: "aktif",
    boyong: false,
    asramaNama: raw.asrama_nama?.trim() || null,
    kamarNama: raw.kamar_nama?.trim() || null,
    programNama: raw.program_nama?.trim() || null,
    subProgramNama: raw.sub_program_nama?.trim() || null,
    label: raw.label?.trim() || null,
  };
}

const AUTOCOMPLETE_CACHE_TTL_MS = 30_000;
const AUTOCOMPLETE_CACHE_MAX_ENTRIES = 200;
const autocompleteCache = new Map<
  string,
  { expiresAt: number; value: MahadayaAutocompleteResponse }
>();

function getCachedAutocomplete(
  key: string
): MahadayaAutocompleteResponse | null {
  const entry = autocompleteCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    autocompleteCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCachedAutocomplete(
  key: string,
  value: MahadayaAutocompleteResponse
) {
  if (autocompleteCache.size >= AUTOCOMPLETE_CACHE_MAX_ENTRIES) {
    const oldestKey = autocompleteCache.keys().next().value;
    if (oldestKey !== undefined) {
      autocompleteCache.delete(oldestKey);
    }
  }
  autocompleteCache.set(key, {
    expiresAt: Date.now() + AUTOCOMPLETE_CACHE_TTL_MS,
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
        `Gagal mengambil data santri (${response.status})`;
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
        "Koneksi ke API santri timeout. Silakan coba lagi.",
        504
      );
    }
    throw new SidafaApiError(
      "Tidak dapat terhubung ke layanan API santri",
      503
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

async function fetchAutocompleteRaw(params: {
  q?: string;
  limit?: number;
  signal?: AbortSignal;
  useCache?: boolean;
}): Promise<MahadayaAutocompleteResponse> {
  const normalizedQ = params.q?.trim() ?? "";
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 20)));

  const query = new URLSearchParams();
  if (normalizedQ) {
    query.set("q", normalizedQ);
  }
  query.set("limit", String(limit));

  const queryString = query.toString();
  if (params.useCache !== false) {
    const cached = getCachedAutocomplete(queryString);
    if (cached) {
      return cached;
    }
  }

  const res = await sidafaFetch<MahadayaAutocompleteResponse>(
    `/rekap-santri/autocomplete?${queryString}`,
    12000,
    params.signal
  );

  if (params.useCache !== false) {
    setCachedAutocomplete(queryString, res);
  }

  return res;
}

/**
 * Autocomplete active students from Mahadaya API.
 * All returned students are guaranteed active & non-boyong by upstream.
 */
export async function searchActiveNonBoyongStudents(params: {
  search?: string;
  limit?: number;
  signal?: AbortSignal;
}): Promise<{
  success: boolean;
  message: string;
  data: SidafaStudent[];
  meta: SidafaAutocompleteMeta;
}> {
  const normalizedQ = params.search?.trim() ?? "";
  const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? 20)));

  const res = await fetchAutocompleteRaw({
    q: normalizedQ,
    limit,
    signal: params.signal,
    useCache: true,
  });

  const mapped = (res.data ?? [])
    .map(mapRawStudent)
    .filter((s) => Boolean(s.idSantri));

  return {
    success: res.success ?? true,
    message: res.message ?? "OK",
    data: mapped,
    meta: {
      count: res.meta?.count ?? mapped.length,
      limit: res.meta?.limit ?? limit,
      query: res.meta?.query ?? normalizedQ,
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

  const target = trimmed.toLowerCase();
  const res = await fetchAutocompleteRaw({
    q: trimmed,
    limit: 20,
    useCache: false,
  });

  const mapped = (res.data ?? []).map(mapRawStudent);
  const exactMatch =
    mapped.find((s) => s.idSantri.toLowerCase() === target) ??
    mapped.find((s) => s.nis.toLowerCase() === target);

  if (!exactMatch) {
    throw new SidafaApiError(
      `Data santri (${trimmed}) tidak ditemukan atau sudah tidak aktif`,
      404
    );
  }

  return exactMatch;
}

export async function findExternalStudentByNis(
  nis: string
): Promise<SidafaStudent> {
  const trimmed = nis.trim();
  if (!trimmed) {
    throw new SidafaApiError("NIS wajib diisi", 400);
  }

  const target = trimmed.toLowerCase();
  const res = await fetchAutocompleteRaw({
    q: trimmed,
    limit: 20,
    useCache: false,
  });

  const mapped = (res.data ?? []).map(mapRawStudent);
  const exactMatch = mapped.find((s) => s.nis.toLowerCase() === target);

  if (!exactMatch) {
    throw new SidafaApiError(
      `Santri dengan NIS ${trimmed} tidak ditemukan atau sudah tidak aktif`,
      404
    );
  }

  return exactMatch;
}
