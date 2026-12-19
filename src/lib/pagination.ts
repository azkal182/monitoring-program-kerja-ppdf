export const MAX_PAGE_SIZE = 200;
export const DEFAULT_PAGE_SIZE = 10;

export interface PaginationMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export function parsePagination(searchParams: URLSearchParams) {
  const limitParam = searchParams.get("limit");
  const offsetParam = searchParams.get("offset");
  const pageParam = searchParams.get("page");
  const pageSizeParam = searchParams.get("pageSize");
  const paginatedFlag = searchParams.get("paginated") === "true";
  const search = searchParams.get("search")?.trim() || undefined;

  const isPaginated = paginatedFlag || pageParam !== null;

  if (isPaginated) {
    const rawPage = pageParam ? parseInt(pageParam, 10) : 1;
    const rawPageSize = pageSizeParam
      ? parseInt(pageSizeParam, 10)
      : limitParam
        ? parseInt(limitParam, 10)
        : DEFAULT_PAGE_SIZE;

    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const pageSize = Number.isFinite(rawPageSize)
      ? Math.min(Math.max(rawPageSize, 1), MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;

    return {
      isPaginated: true as const,
      page,
      pageSize,
      take: pageSize,
      skip: (page - 1) * pageSize,
      search,
    };
  }

  const limitValue = limitParam ? parseInt(limitParam, 10) : NaN;
  const offsetValue = offsetParam ? parseInt(offsetParam, 10) : NaN;

  const take = Number.isFinite(limitValue)
    ? Math.min(Math.max(limitValue, 0), MAX_PAGE_SIZE)
    : undefined;
  const skip = Number.isFinite(offsetValue)
    ? Math.max(offsetValue, 0)
    : undefined;

  return {
    isPaginated: false as const,
    page: 1,
    pageSize: take ?? DEFAULT_PAGE_SIZE,
    take,
    skip,
    search,
  };
}

export function buildPaginatedResponse<T>(
  data: T[],
  total: number,
  page: number,
  pageSize: number
): PaginatedResponse<T> {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return {
    data,
    meta: {
      total,
      page,
      pageSize,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}
