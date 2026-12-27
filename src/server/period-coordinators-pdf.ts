import PDFDocument from "pdfkit/js/pdfkit.standalone";
import { formatInJakarta } from "@/lib/timezone";

export interface PeriodCoordinatorPdfRow {
  cabinetName: string;
  headName: string | null;
  coordinatorUsernames: string[];
}

export interface PeriodCoordinatorsPdfInput {
  periodName: string;
  leaderName: string | null;
  rows: PeriodCoordinatorPdfRow[];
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

interface ColumnDef {
  label: string;
  width: number;
  align?: "left" | "center" | "right";
  value: (row: PeriodCoordinatorPdfRow, index: number) => string;
}

const COLUMNS: ColumnDef[] = [
  {
    label: "No",
    width: 32,
    align: "center",
    value: (_row, idx) => String(idx + 1),
  },
  {
    label: "Nama Departemen / Kabinet",
    width: 180,
    align: "left",
    value: (row) => row.cabinetName,
  },
  {
    label: "Nama Ketua",
    width: 165,
    align: "left",
    value: (row) => row.headName || "Belum ditentukan",
  },
  {
    label: "Username Koordinator",
    width: 138.28,
    align: "left",
    value: (row) =>
      row.coordinatorUsernames.length > 0
        ? row.coordinatorUsernames.map((u) => `@${u}`).join("\n")
        : "Belum ada akun",
  },
];

export async function renderPeriodCoordinatorsPdf({
  periodName,
  leaderName,
  rows,
  generatedBy,
  generatedAt,
}: PeriodCoordinatorsPdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: `Daftar Koordinator & Ketua Kabinet — ${periodName}`,
      Author: generatedBy,
      Subject: "Daftar Koordinator, Nama Ketua, Departemen, dan Username",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  drawHeader(doc, periodName, leaderName, rows.length, generatedBy, generatedAt);
  drawTable(doc, rows);
  addPageNumbers(doc);

  doc.end();
  return done;
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  periodName: string,
  leaderName: string | null,
  totalCabinets: number,
  generatedBy: string,
  generatedAt: Date
) {
  doc
    .font("Helvetica-Bold")
    .fontSize(16)
    .fillColor(COLOR_PRIMARY_DARK)
    .text("DAFTAR KOORDINATOR & KETUA KABINET", MARGIN, 36, {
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
    .text("Periode: ", MARGIN, doc.y, { continued: true })
    .font("Helvetica")
    .fillColor(COLOR_PRIMARY_DARK)
    .text(`${periodName} (${totalCabinets} departemen/kabinet)`);

  if (leaderName) {
    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor(COLOR_TEXT_DARK)
      .text("Ketua Pondok: ", MARGIN, doc.y + 3, { continued: true })
      .font("Helvetica")
      .fillColor(COLOR_TEXT_DARK)
      .text(leaderName);
  }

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
    doc.text(col.label, x + 6, y + 7, {
      width: col.width - 12,
      align: col.align ?? "left",
      lineBreak: false,
    });
    x += col.width;
  }

  return y + headerHeight;
}

function drawTable(doc: PDFKit.PDFDocument, rows: PeriodCoordinatorPdfRow[]) {
  let y = drawTableHeader(doc, doc.y);

  if (rows.length === 0) {
    doc
      .rect(MARGIN, y, CONTENT_WIDTH, 28)
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.5)
      .stroke();
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(COLOR_TEXT_MUTED)
      .text("Belum ada kabinet/departemen pada periode ini.", MARGIN, y + 9, {
        width: CONTENT_WIDTH,
        align: "center",
      });
    return;
  }

  rows.forEach((row, index) => {
    doc.font("Helvetica").fontSize(8.5);
    const cellPaddingY = 6;
    const cellHeights = COLUMNS.map((col) =>
      doc.heightOfString(col.value(row, index), {
        width: col.width - 12,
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
    for (let colIdx = 0; colIdx < COLUMNS.length; colIdx++) {
      const col = COLUMNS[colIdx];
      const text = col.value(row, index);
      const isMissing =
        (colIdx === 2 && !row.headName) ||
        (colIdx === 3 && row.coordinatorUsernames.length === 0);

      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(isMissing ? COLOR_TEXT_MUTED : COLOR_TEXT_DARK)
        .text(text, x + 6, y + cellPaddingY, {
          width: col.width - 12,
          align: col.align ?? "left",
        });
      x += col.width;
    }

    y += rowHeight;
  });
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
