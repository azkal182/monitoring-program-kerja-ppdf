import ExcelJS from "exceljs";
import {
  CandidateStatus,
  LegacyOfficerFollowUpStatus,
  ManagementPeriodStatus,
} from "@/generated/prisma/client";
import prisma from "@/lib/prisma";

export type LegacyMatchStatus =
  | "UNASSIGNED"
  | "CLOSED"
  | "PENDING"
  | "APPROVED"
  | "REJECTED";

export interface LegacyOfficerProposalMatch {
  candidateId: string;
  cabinetId: string;
  cabinetName: string;
  status: CandidateStatus;
  proposalNote: string | null;
  decisionReason: string | null;
}

export type LegacyOfficerSource = "PREVIOUS_PERIOD" | "EXCEL_IMPORT";

export interface LegacyOfficerWithMatch {
  id: string;
  idSantri: string | null;
  nis: string;
  nama: string;
  oldUnit: string | null;
  alamat: string | null;
  batchLabel: string | null;
  followUpStatus: LegacyOfficerFollowUpStatus;
  followUpNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  matchStatus: LegacyMatchStatus;
  matchedProposals: LegacyOfficerProposalMatch[];
}

export interface LegacyOfficersOverview {
  source: LegacyOfficerSource;
  previousPeriod: {
    id: string;
    name: string;
  } | null;
  activePeriod: {
    id: string;
    name: string;
    isRatified: boolean;
    isSubmissionLocked: boolean;
    memberCabinets: {
      id: string;
      name: string;
      divisionId: string;
      memberQuota: number | null;
    }[];
  } | null;
  batchLabels: string[];
  units: string[];
  summary: {
    totalTracked: number;
    unassignedCount: number;
    closedCount: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    excludedLeaderCount: number;
  };
  data: LegacyOfficerWithMatch[];
}

export interface ParsedLegacyOfficerRow {
  nis: string;
  nama: string;
  oldUnit: string | null;
  alamat: string | null;
}

function normalizeNis(nis: string | null | undefined): string {
  return (nis ?? "").trim().toUpperCase();
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value).trim();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text ?? "")
        .join("")
        .trim();
    }
    if ("result" in value && value.result !== undefined && value.result !== null) {
      return String(value.result).trim();
    }
  }
  return "";
}

/**
 * Parse .xlsx file (supports the pondok "Rekap Santri" layout:
 * No | NIS | Nama Santri | Tempat Lahir | Tanggal Lahir | Nama Ayah | Nama Ibu | Kamar | (Alamat)
 * as well as simpler custom templates with NIS + Nama + Kamar/Unit + Alamat).
 */
export async function parseLegacyOfficersExcel(buffer: ArrayBuffer): Promise<{
  rows: ParsedLegacyOfficerRow[];
  skippedRows: number;
}> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error("File Excel tidak memiliki sheet yang dapat dibaca.");
  }

  // Locate header row (scan first 10 rows for NIS + Nama)
  let headerRowIndex = 1;
  let nisCol = -1;
  let nameCol = -1;
  let unitCol = -1;
  let addressCol = -1;

  const maxScanRow = Math.min(10, worksheet.rowCount);
  for (let r = 1; r <= maxScanRow; r++) {
    const row = worksheet.getRow(r);
    let foundNis = -1;
    let foundName = -1;
    let foundUnit = -1;
    let foundAddress = -1;

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const header = cellToString(cell.value).toLowerCase();
      if (!header) return;

      if (foundNis === -1 && (header === "nis" || header.includes("nis"))) {
        foundNis = colNumber;
      } else if (
        foundName === -1 &&
        (header === "nama" ||
          header === "nama santri" ||
          header === "nama lengkap" ||
          (header.includes("nama") &&
            !header.includes("ayah") &&
            !header.includes("ibu")))
      ) {
        foundName = colNumber;
      } else if (
        foundUnit === -1 &&
        (header === "kamar" ||
          header.includes("unit") ||
          header.includes("divisi") ||
          header.includes("kabinet") ||
          header.includes("bagian") ||
          header.includes("jabatan"))
      ) {
        foundUnit = colNumber;
      } else if (foundAddress === -1 && header.includes("alamat")) {
        foundAddress = colNumber;
      }
    });

    if (foundNis !== -1 && foundName !== -1) {
      headerRowIndex = r;
      nisCol = foundNis;
      nameCol = foundName;
      unitCol = foundUnit;
      addressCol = foundAddress;
      break;
    }
  }

  if (nisCol === -1 || nameCol === -1) {
    throw new Error(
      'Header kolom "NIS" dan "Nama Santri" tidak ditemukan pada 10 baris pertama file Excel.'
    );
  }

  // In "Rekap Santri", column I (right after Kamar) holds address without a header label.
  if (addressCol === -1 && unitCol !== -1) {
    const candidateCol = unitCol + 1;
    const headerVal = cellToString(
      worksheet.getRow(headerRowIndex).getCell(candidateCol).value
    );
    const sampleVal = cellToString(
      worksheet.getRow(headerRowIndex + 1).getCell(candidateCol).value
    );
    if (!headerVal && sampleVal) {
      addressCol = candidateCol;
    }
  }

  const deduped = new Map<string, ParsedLegacyOfficerRow>();
  let skippedRows = 0;

  for (let r = headerRowIndex + 1; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    const rawNis = cellToString(row.getCell(nisCol).value);
    const rawName = cellToString(row.getCell(nameCol).value);
    const rawUnit =
      unitCol !== -1 ? cellToString(row.getCell(unitCol).value) : "";
    const rawAddress =
      addressCol !== -1 ? cellToString(row.getCell(addressCol).value) : "";

    if (!rawNis && !rawName) {
      continue;
    }

    if (!rawNis || !rawName) {
      skippedRows++;
      continue;
    }

    const nis = rawNis.replace(/\s+/g, "");
    const nama = rawName.replace(/\s+/g, " ").trim();
    const oldUnit = rawUnit ? rawUnit.replace(/\s+/g, " ").trim() : null;
    const alamat =
      rawAddress && rawAddress !== "-"
        ? rawAddress.replace(/\s+/g, " ").trim()
        : null;

    deduped.set(normalizeNis(nis), {
      nis,
      nama,
      oldUnit,
      alamat,
    });
  }

  return {
    rows: Array.from(deduped.values()),
    skippedRows,
  };
}

export async function getLegacyOfficersOverview(filters?: {
  matchStatus?: LegacyMatchStatus | "ALL";
  followUpStatus?: LegacyOfficerFollowUpStatus | "ALL";
  oldUnit?: string;
  search?: string;
}): Promise<LegacyOfficersOverview> {
  const [preparingPeriod, operationalPeriod, latestArchivedPeriod] =
    await Promise.all([
      prisma.managementPeriod.findFirst({
        where: {
          status: {
            in: [
              ManagementPeriodStatus.CONSOLIDATION,
              ManagementPeriodStatus.PLANNING,
            ],
          },
        },
        include: {
          cabinets: {
            select: {
              id: true,
              name: true,
              divisionId: true,
              hasMembers: true,
              memberQuota: true,
              headIdSantri: true,
              headNis: true,
              order: true,
            },
            orderBy: [{ order: "asc" }, { name: "asc" }],
          },
          candidates: {
            include: {
              cabinet: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
            orderBy: [{ createdAt: "asc" }],
          },
        },
      }),
      prisma.managementPeriod.findFirst({
        where: { status: ManagementPeriodStatus.OPERATIONAL },
        include: {
          cabinets: {
            select: {
              id: true,
              name: true,
              divisionId: true,
              hasMembers: true,
              memberQuota: true,
              headIdSantri: true,
              headNis: true,
              order: true,
            },
            orderBy: [{ order: "asc" }, { name: "asc" }],
          },
          candidates: {
            include: {
              cabinet: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
            orderBy: [{ createdAt: "asc" }],
          },
        },
      }),
      prisma.managementPeriod.findFirst({
        where: { status: ManagementPeriodStatus.ARCHIVED },
        orderBy: [{ operationalStartedAt: "desc" }, { createdAt: "desc" }],
        include: {
          candidates: {
            where: { status: CandidateStatus.APPROVED },
            include: {
              cabinet: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
            orderBy: [{ cabinet: { order: "asc" } }, { nama: "asc" }],
          },
        },
      }),
    ]);

  // Target period for candidate matching: preparing (CONSOLIDATION/PLANNING) if present, else OPERATIONAL
  const activePeriod = preparingPeriod ?? operationalPeriod;

  // Previous period for comparison:
  // If a new period is preparing while an operational period is running -> compare against the operational period!
  // Otherwise -> compare against the latest archived period (if any).
  const previousPeriod =
    preparingPeriod && operationalPeriod
      ? {
          id: operationalPeriod.id,
          name: operationalPeriod.name,
          candidates: operationalPeriod.candidates.filter(
            (c) => c.status === CandidateStatus.APPROVED
          ),
        }
      : latestArchivedPeriod;

  const source: LegacyOfficerSource = previousPeriod
    ? "PREVIOUS_PERIOD"
    : "EXCEL_IMPORT";

  const sourceRows: {
    id: string;
    idSantri: string | null;
    nis: string;
    nama: string;
    oldUnit: string | null;
    alamat: string | null;
    batchLabel: string | null;
    followUpStatus: LegacyOfficerFollowUpStatus;
    followUpNote: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[] = previousPeriod
    ? previousPeriod.candidates.map((c) => ({
        id: c.id,
        idSantri: c.idSantri,
        nis: c.nis,
        nama: c.nama,
        oldUnit: c.cabinet.name,
        alamat: c.alamat || null,
        batchLabel: previousPeriod.name,
        followUpStatus: LegacyOfficerFollowUpStatus.BELUM_DITENTUKAN,
        followUpNote: null,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      }))
    : (
        await prisma.legacyOfficer.findMany({
          orderBy: [{ oldUnit: "asc" }, { nama: "asc" }],
        })
      ).map((o) => ({
        ...o,
        idSantri: null,
      }));

  // Exclude Ketua Pondok & Ketua Kabinet of the active period from member tracking
  const excludedLeaderNis = new Set<string>();
  const excludedLeaderIdSantri = new Set<string>();
  if (activePeriod) {
    if (activePeriod.leaderNis) {
      excludedLeaderNis.add(normalizeNis(activePeriod.leaderNis));
    }
    if (activePeriod.leaderIdSantri) {
      excludedLeaderIdSantri.add(activePeriod.leaderIdSantri);
    }
    for (const cab of activePeriod.cabinets) {
      if (cab.headNis) {
        excludedLeaderNis.add(normalizeNis(cab.headNis));
      }
      if (cab.headIdSantri) {
        excludedLeaderIdSantri.add(cab.headIdSantri);
      }
    }
  }

  // Group ConsolidationCandidate (members/proposals) by normalized NIS and idSantri
  const candidatesByNis = new Map<string, LegacyOfficerProposalMatch[]>();
  const candidatesByIdSantri = new Map<string, LegacyOfficerProposalMatch[]>();
  if (activePeriod) {
    for (const candidate of activePeriod.candidates) {
      const proposal: LegacyOfficerProposalMatch = {
        candidateId: candidate.id,
        cabinetId: candidate.cabinetId,
        cabinetName: candidate.cabinet.name,
        status: candidate.status,
        proposalNote: candidate.proposalNote,
        decisionReason: candidate.decisionReason,
      };

      const nisKey = normalizeNis(candidate.nis);
      if (nisKey) {
        const list = candidatesByNis.get(nisKey) ?? [];
        list.push(proposal);
        candidatesByNis.set(nisKey, list);
      }
      if (candidate.idSantri) {
        const list = candidatesByIdSantri.get(candidate.idSantri) ?? [];
        list.push(proposal);
        candidatesByIdSantri.set(candidate.idSantri, list);
      }
    }
  }

  let excludedLeaderCount = 0;
  const tracked: LegacyOfficerWithMatch[] = [];
  const unitSet = new Set<string>();
  const batchSet = new Set<string>();

  for (const officer of sourceRows) {
    const key = normalizeNis(officer.nis);
    if (
      excludedLeaderNis.has(key) ||
      (officer.idSantri && excludedLeaderIdSantri.has(officer.idSantri))
    ) {
      excludedLeaderCount++;
      continue;
    }

    if (officer.oldUnit) unitSet.add(officer.oldUnit);
    if (officer.batchLabel) batchSet.add(officer.batchLabel);

    const proposals =
      (officer.idSantri
        ? candidatesByIdSantri.get(officer.idSantri)
        : undefined) ??
      candidatesByNis.get(key) ??
      [];
    let matchStatus: LegacyMatchStatus = "UNASSIGNED";
    if (proposals.some((p) => p.status === CandidateStatus.APPROVED)) {
      matchStatus = "APPROVED";
    } else if (proposals.some((p) => p.status === CandidateStatus.PENDING)) {
      matchStatus = "PENDING";
    } else if (proposals.length > 0) {
      matchStatus = "REJECTED";
    } else if (
      officer.followUpStatus === LegacyOfficerFollowUpStatus.BOYONG ||
      officer.followUpStatus === LegacyOfficerFollowUpStatus.TIDAK_LANJUT
    ) {
      matchStatus = "CLOSED";
    }

    tracked.push({
      ...officer,
      matchStatus,
      matchedProposals: proposals,
    });
  }

  const summary = {
    totalTracked: tracked.length,
    unassignedCount: tracked.filter((o) => o.matchStatus === "UNASSIGNED")
      .length,
    closedCount: tracked.filter((o) => o.matchStatus === "CLOSED").length,
    pendingCount: tracked.filter((o) => o.matchStatus === "PENDING").length,
    approvedCount: tracked.filter((o) => o.matchStatus === "APPROVED").length,
    rejectedCount: tracked.filter((o) => o.matchStatus === "REJECTED").length,
    excludedLeaderCount,
  };

  let filtered = tracked;
  if (filters?.matchStatus && filters.matchStatus !== "ALL") {
    filtered = filtered.filter((o) => o.matchStatus === filters.matchStatus);
  }
  if (
    source === "EXCEL_IMPORT" &&
    filters?.followUpStatus &&
    filters.followUpStatus !== "ALL"
  ) {
    filtered = filtered.filter(
      (o) => o.followUpStatus === filters.followUpStatus
    );
  }
  if (filters?.oldUnit && filters.oldUnit !== "ALL") {
    filtered = filtered.filter((o) => (o.oldUnit ?? "") === filters.oldUnit);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    filtered = filtered.filter(
      (o) =>
        o.nama.toLowerCase().includes(q) ||
        o.nis.toLowerCase().includes(q) ||
        (o.oldUnit ?? "").toLowerCase().includes(q) ||
        (o.alamat ?? "").toLowerCase().includes(q)
    );
  }

  return {
    source,
    previousPeriod: previousPeriod
      ? { id: previousPeriod.id, name: previousPeriod.name }
      : null,
    activePeriod: activePeriod
      ? {
          id: activePeriod.id,
          name: activePeriod.name,
          isRatified: activePeriod.isRatified,
          isSubmissionLocked: activePeriod.isSubmissionLocked,
          memberCabinets: activePeriod.cabinets
            .filter((c) => c.hasMembers)
            .map((c) => ({
              id: c.id,
              name: c.name,
              divisionId: c.divisionId,
              memberQuota: c.memberQuota,
            })),
        }
      : null,
    batchLabels: Array.from(batchSet).sort(),
    units: Array.from(unitSet).sort((a, b) => a.localeCompare(b, "id")),
    summary,
    data: filtered,
  };
}

function matchStatusLabel(status: LegacyMatchStatus): string {
  switch (status) {
    case "UNASSIGNED":
      return "Belum Masuk Kandidat";
    case "CLOSED":
      return "Selesai / Tidak Lanjut";
    case "PENDING":
      return "Menunggu Konsolidasi";
    case "APPROVED":
      return "Sudah Disetujui";
    case "REJECTED":
      return "Ditolak";
  }
}

function followUpLabel(status: LegacyOfficerFollowUpStatus): string {
  switch (status) {
    case "BELUM_DITENTUKAN":
      return "Belum Ditentukan";
    case "LANJUT":
      return "Lanjut";
    case "BOYONG":
      return "Boyong";
    case "TIDAK_LANJUT":
      return "Tidak Lanjut";
  }
}

export async function buildLegacyOfficersExcelBuffer(
  overview: LegacyOfficersOverview
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Pendataan Pengurus Lama");

  sheet.columns = [
    { header: "No", key: "no", width: 6 },
    { header: "NIS", key: "nis", width: 18 },
    { header: "Nama Santri", key: "nama", width: 32 },
    { header: "Unit / Kamar Lama", key: "oldUnit", width: 30 },
    { header: "Status Periode Terbaru", key: "matchStatus", width: 22 },
    { header: "Kabinet Kandidat / Anggota", key: "cabinets", width: 30 },
    { header: "Tindak Lanjut", key: "followUpStatus", width: 18 },
    { header: "Catatan Tindak Lanjut", key: "followUpNote", width: 30 },
    { header: "Alamat", key: "alamat", width: 42 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F766E" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "left" };
  headerRow.height = 24;

  overview.data.forEach((item, index) => {
    const cabinetText =
      item.matchedProposals.length > 0
        ? item.matchedProposals
            .map((p) => {
              const st =
                p.status === "APPROVED"
                  ? "Disetujui"
                  : p.status === "PENDING"
                    ? "Menunggu"
                    : "Ditolak";
              return `${p.cabinetName} (${st})`;
            })
            .join(", ")
        : "-";

    sheet.addRow({
      no: index + 1,
      nis: item.nis,
      nama: item.nama,
      oldUnit: item.oldUnit ?? "-",
      matchStatus: matchStatusLabel(item.matchStatus),
      cabinets: cabinetText,
      followUpStatus: followUpLabel(item.followUpStatus),
      followUpNote: item.followUpNote ?? "-",
      alamat: item.alamat ?? "-",
    });
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
