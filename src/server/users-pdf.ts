import PDFDocument from "pdfkit/js/pdfkit.standalone";
import { Role } from "@/generated/prisma/enums";
import { formatInJakarta } from "@/lib/timezone";
import type { DivisionAccountCoverage } from "@/server/user-coverage";

export interface UsersPdfRow {
  name: string;
  username: string;
  role: Role;
  divisionName: string | null;
  createdAt: Date;
}

export interface UsersPdfInput {
  users: UsersPdfRow[];
  roleFilter?: Role;
  coverage?: DivisionAccountCoverage;
  generatedBy: string;
  generatedAt: Date;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 56;

const COLOR_PRIMARY = "#0d9488";
const COLOR_PRIMARY_DARK = "#0f766e";
const COLOR_TEXT_DARK = "#111827";
const COLOR_TEXT_MUTED = "#4b5563";
const COLOR_BORDER = "#e5e7eb";
const COLOR_ZEBRA = "#f9fafb";

const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  KOORDINATOR: "Koordinator",
  ANGGOTA: "Anggota",
};

interface ColumnDef {
  label: string;
  width: number;
  align?: "left" | "center" | "right";
  value: (row: UsersPdfRow, index: number) => string;
}

const COLUMNS: ColumnDef[] = [
  {
    label: "No",
    width: 32,
    align: "center",
    value: (_row, idx) => String(idx + 1),
  },
  {
    label: "Nama",
    width: 165,
    align: "left",
    value: (row) => row.name,
  },
  {
    label: "Username",
    width: 135,
    align: "left",
    value: (row) => `@${row.username}`,
  },
  {
    label: "Role",
    width: 73,
    align: "left",
    value: (row) => ROLE_LABELS[row.role],
  },
  {
    label: "Departemen",
    width: 110.28,
    align: "left",
    value: (row) => row.divisionName || "-",
  },
];

export async function renderUsersPdf({
  users,
  roleFilter,
  coverage,
  generatedBy,
  generatedAt,
}: UsersPdfInput): Promise<Buffer> {
  const roleLabel = roleFilter ? ROLE_LABELS[roleFilter] : "Semua Role";

  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: `Daftar Pengguna (${roleLabel})`,
      Author: generatedBy,
      Subject: "Daftar Pengguna Sistem Monitoring Program Kerja PPDF",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  drawHeader(doc, roleLabel, users.length, generatedBy, generatedAt);
  const endY = drawTable(doc, users);
  if (coverage && (!roleFilter || roleFilter === Role.KOORDINATOR)) {
    drawCoverageNotes(doc, coverage, endY + 16);
  }
  addPageNumbers(doc);

  doc.end();
  return done;
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  roleLabel: string,
  totalUsers: number,
  generatedBy: string,
  generatedAt: Date
) {
  doc
    .font("Helvetica-Bold")
    .fontSize(16)
    .fillColor(COLOR_PRIMARY_DARK)
    .text("DAFTAR PENGGUNA SISTEM", MARGIN, 36, {
      align: "center",
      width: CONTENT_WIDTH,
    })
    .fontSize(11)
    .fillColor(COLOR_TEXT_DARK)
    .text("PONDOK PESANTREN DARUL FALAH", {
      align: "center",
      width: CONTENT_WIDTH,
    });

  doc.moveDown(0.5);

  const yLine = doc.y;
  doc
    .moveTo(MARGIN, yLine)
    .lineTo(PAGE_WIDTH - MARGIN, yLine)
    .lineWidth(2)
    .strokeColor(COLOR_PRIMARY)
    .stroke();
  doc
    .moveTo(MARGIN, yLine + 3)
    .lineTo(PAGE_WIDTH - MARGIN, yLine + 3)
    .lineWidth(0.5)
    .strokeColor(COLOR_PRIMARY)
    .stroke();

  doc.y = yLine + 14;

  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(COLOR_TEXT_DARK)
    .text("Filter Role: ", MARGIN, doc.y, { continued: true })
    .font("Helvetica")
    .fillColor(COLOR_PRIMARY_DARK)
    .text(`${roleLabel} (${totalUsers} pengguna)`);

  doc
    .font("Helvetica-Bold")
    .fontSize(9.5)
    .fillColor(COLOR_TEXT_DARK)
    .text("Dicetak pada: ", MARGIN, doc.y + 3, { continued: true })
    .font("Helvetica")
    .fillColor(COLOR_TEXT_MUTED)
    .text(
      `${formatInJakarta(generatedAt, "dd MMM yyyy, HH:mm")} WIB oleh ${generatedBy}`
    );

  doc.y += 16;
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  const headerHeight = 24;
  doc
    .rect(MARGIN, y, CONTENT_WIDTH, headerHeight)
    .fillColor(COLOR_PRIMARY_DARK)
    .fill();

  let x = MARGIN;
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff");

  for (const col of COLUMNS) {
    doc.text(col.label, x + 5, y + 7, {
      width: col.width - 10,
      align: col.align ?? "left",
      lineBreak: false,
    });
    x += col.width;
  }

  return y + headerHeight;
}

function drawTable(doc: PDFKit.PDFDocument, users: UsersPdfRow[]): number {
  let y = drawTableHeader(doc, doc.y);

  if (users.length === 0) {
    doc
      .rect(MARGIN, y, CONTENT_WIDTH, 28)
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.5)
      .stroke();
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_TEXT_MUTED)
      .text("Tidak ada data pengguna untuk filter ini.", MARGIN, y + 9, {
        width: CONTENT_WIDTH,
        align: "center",
      });
    return y + 28;
  }

  users.forEach((user, index) => {
    doc.font("Helvetica").fontSize(8.5);
    const cellPaddingY = 6;
    const cellHeights = COLUMNS.map((col) =>
      doc.heightOfString(col.value(user, index), {
        width: col.width - 10,
        align: col.align ?? "left",
      })
    );
    const rowHeight = Math.max(22, Math.max(...cellHeights) + cellPaddingY * 2);

    if (y + rowHeight > BOTTOM_LIMIT) {
      doc.addPage();
      y = drawTableHeader(doc, MARGIN);
    }

    if (index % 2 === 1) {
      doc
        .rect(MARGIN, y, CONTENT_WIDTH, rowHeight)
        .fillColor(COLOR_ZEBRA)
        .fill();
    }

    doc
      .moveTo(MARGIN, y + rowHeight)
      .lineTo(MARGIN + CONTENT_WIDTH, y + rowHeight)
      .lineWidth(0.5)
      .strokeColor(COLOR_BORDER)
      .stroke();

    let x = MARGIN;
    doc.font("Helvetica").fontSize(8.5).fillColor(COLOR_TEXT_DARK);

    for (const col of COLUMNS) {
      const text = col.value(user, index);
      doc.text(text, x + 5, y + cellPaddingY, {
        width: col.width - 10,
        align: col.align ?? "left",
      });
      x += col.width;
    }

    y += rowHeight;
  });

  return y;
}

function drawCoverageNotes(
  doc: PDFKit.PDFDocument,
  coverage: DivisionAccountCoverage,
  startY: number
) {
  const missingCoord = coverage.divisionsWithoutCoordinator;
  const missingAny = coverage.divisionsWithoutAnyAccount;
  if (missingCoord.length === 0 && missingAny.length === 0) {
    return;
  }

  const lines: string[] = [];
  if (missingAny.length > 0) {
    lines.push(
      `Departemen belum punya akun sama sekali (${missingAny.length}): ${missingAny
        .map((d) => d.name)
        .join(", ")}.`
    );
  }
  if (missingCoord.length > 0) {
    lines.push(
      `Departemen belum punya akun Koordinator (${missingCoord.length}): ${missingCoord
        .map((d) => d.name)
        .join(", ")}.`
    );
  }

  doc.font("Helvetica").fontSize(8.5);
  const textHeight = lines.reduce(
    (sum, line) =>
      sum + doc.heightOfString(line, { width: CONTENT_WIDTH - 20 }) + 4,
    0
  );
  const boxHeight = 26 + textHeight;

  let y = startY;
  if (y + boxHeight > BOTTOM_LIMIT) {
    doc.addPage();
    y = MARGIN;
  }

  doc
    .rect(MARGIN, y, CONTENT_WIDTH, boxHeight)
    .fillColor("#fffbeb")
    .fill()
    .rect(MARGIN, y, CONTENT_WIDTH, boxHeight)
    .strokeColor("#fcd34d")
    .lineWidth(0.75)
    .stroke();

  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor("#92400e")
    .text("Catatan Kelengkapan Akun Departemen Aktif", MARGIN + 10, y + 8, {
      width: CONTENT_WIDTH - 20,
    });

  let lineY = y + 22;
  doc.font("Helvetica").fontSize(8.5).fillColor("#78350f");
  for (const line of lines) {
    doc.text(`• ${line}`, MARGIN + 10, lineY, {
      width: CONTENT_WIDTH - 20,
    });
    lineY += doc.heightOfString(`• ${line}`, { width: CONTENT_WIDTH - 20 }) + 4;
  }
}

function addPageNumbers(doc: PDFKit.PDFDocument) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLOR_TEXT_MUTED)
      .text(
        `Halaman ${i - range.start + 1} dari ${range.count}`,
        MARGIN,
        PAGE_HEIGHT - 32,
        {
          width: CONTENT_WIDTH,
          align: "right",
        }
      );
  }
}
