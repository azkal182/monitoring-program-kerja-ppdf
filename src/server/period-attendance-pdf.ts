import PDFDocument from "pdfkit/js/pdfkit.standalone";
import { formatInJakarta } from "@/lib/timezone";

export interface AttendanceOfficerRow {
  nama: string;
  nis: string;
  cabinetName: string;
}

export interface PeriodAttendancePdfInput {
  periodName: string;
  rows: AttendanceOfficerRow[];
  generatedBy: string;
  generatedAt: Date;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 54;

const COLOR_PRIMARY = "#0d9488";
const COLOR_PRIMARY_DARK = "#0f766e";
const COLOR_TEXT_DARK = "#111827";
const COLOR_TEXT_MUTED = "#4b5563";
const COLOR_BORDER = "#cbd5e1";
const COLOR_ZEBRA = "#f8fafc";

const COL_NO = 28;
const COL_NAMA = 185;
const COL_KABINET = 160;
const COL_TTD = CONTENT_WIDTH - COL_NO - COL_NAMA - COL_KABINET; // 150.28

export async function renderPeriodAttendancePdf({
  periodName,
  rows,
  generatedBy,
  generatedAt,
}: PeriodAttendancePdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: `Daftar Hadir Pengurus — ${periodName}`,
      Author: generatedBy,
      Subject: "Daftar Hadir / Absensi Pengurus Pondok Pesantren Darul Falah",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  drawHeader(doc, periodName, rows.length, generatedAt);
  const endY = drawAttendanceTable(doc, rows);
  drawFooterSignature(doc, endY + 20, generatedBy, generatedAt);
  addPageNumbers(doc);

  doc.end();
  return done;
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  periodName: string,
  totalOfficers: number,
  generatedAt: Date
) {
  doc
    .font("Helvetica-Bold")
    .fontSize(15)
    .fillColor(COLOR_PRIMARY_DARK)
    .text("DAFTAR HADIR / ABSENSI PENGURUS", MARGIN, 32, {
      align: "center",
      width: CONTENT_WIDTH,
    })
    .fontSize(11)
    .fillColor(COLOR_TEXT_DARK)
    .text("PONDOK PESANTREN DARUL FALAH", {
      align: "center",
      width: CONTENT_WIDTH,
    });

  doc.moveDown(0.45);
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

  const metaY = yLine + 12;
  doc.fontSize(9).fillColor(COLOR_TEXT_DARK);

  // Left column metadata
  doc
    .font("Helvetica-Bold")
    .text("Periode", MARGIN, metaY, { width: 70 })
    .font("Helvetica")
    .text(`: ${periodName} (${totalOfficers} anggota)`, MARGIN + 72, metaY, {
      width: 240,
    });

  doc
    .font("Helvetica-Bold")
    .text("Acara / Rapat", MARGIN, metaY + 15, { width: 70 })
    .font("Helvetica")
    .text(": ..................................................", MARGIN + 72, metaY + 15, {
      width: 240,
    });

  // Right column metadata
  const rightX = MARGIN + 320;
  doc
    .font("Helvetica-Bold")
    .text("Hari / Tanggal", rightX, metaY, { width: 72 })
    .font("Helvetica")
    .text(": .............................", rightX + 74, metaY, { width: 130 });

  doc
    .font("Helvetica-Bold")
    .text("Tempat", rightX, metaY + 15, { width: 72 })
    .font("Helvetica")
    .text(": .............................", rightX + 74, metaY + 15, {
      width: 130,
    });

  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(COLOR_TEXT_MUTED)
    .text(
      `Dicetak: ${formatInJakarta(generatedAt, "dd MMM yyyy, HH:mm")} WIB (Hanya Anggota — Tanpa Ketua Pondok & Ketua Kabinet)`,
      MARGIN,
      metaY + 33
    );

  doc.y = metaY + 48;
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  const h = 24;
  doc
    .rect(MARGIN, y, CONTENT_WIDTH, h)
    .fillColor(COLOR_PRIMARY_DARK)
    .fill();

  doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#ffffff");
  let x = MARGIN;
  doc.text("No", x + 3, y + 7, {
    width: COL_NO - 6,
    align: "center",
    lineBreak: false,
  });
  x += COL_NO;
  doc.text("Nama Anggota", x + 5, y + 7, {
    width: COL_NAMA - 10,
    lineBreak: false,
  });
  x += COL_NAMA;
  doc.text("Kabinet / Departemen", x + 5, y + 7, {
    width: COL_KABINET - 10,
    lineBreak: false,
  });
  x += COL_KABINET;
  doc.text("Tanda Tangan", x + 5, y + 7, {
    width: COL_TTD - 10,
    align: "center",
    lineBreak: false,
  });

  return y + h;
}

function drawAttendanceTable(
  doc: PDFKit.PDFDocument,
  rows: AttendanceOfficerRow[]
): number {
  let y = drawTableHeader(doc, doc.y);

  if (rows.length === 0) {
    const rowH = 28;
    doc
      .rect(MARGIN, y, CONTENT_WIDTH, rowH)
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.5)
      .stroke();
    doc
      .font("Helvetica-Oblique")
      .fontSize(9)
      .fillColor(COLOR_TEXT_MUTED)
      .text("Belum ada anggota aktif pada periode ini.", MARGIN, y + 9, {
        width: CONTENT_WIDTH,
        align: "center",
      });
    return y + rowH;
  }

  rows.forEach((row, index) => {
    doc.font("Helvetica").fontSize(8.5);
    const padY = 6;
    const hNama = doc.heightOfString(row.nama, { width: COL_NAMA - 10 });
    const hKab = doc.heightOfString(row.cabinetName, {
      width: COL_KABINET - 10,
    });
    // Comfortable 28pt minimum row height for handwritten signatures
    const rowH = Math.max(28, Math.max(hNama, hKab) + padY * 2);

    if (y + rowH > BOTTOM_LIMIT) {
      doc.addPage();
      y = drawTableHeader(doc, MARGIN);
    }

    if (index % 2 === 1) {
      doc
        .rect(MARGIN, y, CONTENT_WIDTH, rowH)
        .fillColor(COLOR_ZEBRA)
        .fill();
    }

    doc
      .rect(MARGIN, y, CONTENT_WIDTH, rowH)
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.5)
      .stroke();

    const colXs = [
      MARGIN + COL_NO,
      MARGIN + COL_NO + COL_NAMA,
      MARGIN + COL_NO + COL_NAMA + COL_KABINET,
    ];
    for (const cx of colXs) {
      doc
        .moveTo(cx, y)
        .lineTo(cx, y + rowH)
        .strokeColor(COLOR_BORDER)
        .lineWidth(0.4)
        .stroke();
    }

    let x = MARGIN;
    doc.font("Helvetica").fontSize(8.5).fillColor(COLOR_TEXT_DARK);
    doc.text(String(index + 1), x + 3, y + padY + 2, {
      width: COL_NO - 6,
      align: "center",
    });
    x += COL_NO;

    doc
      .font("Helvetica")
      .fillColor(COLOR_TEXT_DARK)
      .text(row.nama, x + 5, y + padY, { width: COL_NAMA - 10 });
    x += COL_NAMA;

    doc
      .fillColor(COLOR_TEXT_DARK)
      .text(row.cabinetName, x + 5, y + padY, { width: COL_KABINET - 10 });
    x += COL_KABINET;

    // Zig-zag signature slot (odd on left half, even on right half)
    const numStr = `${index + 1}.`;
    const isEven = (index + 1) % 2 === 0;
    const halfW = (COL_TTD - 12) / 2;
    const sigX = isEven ? x + 6 + halfW : x + 6;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLOR_TEXT_MUTED)
      .text(numStr, sigX, y + 6, { width: halfW });

    y += rowH;
  });

  return y;
}

function drawFooterSignature(
  doc: PDFKit.PDFDocument,
  startY: number,
  generatedBy: string,
  generatedAt: Date
) {
  let y = startY;
  if (y + 85 > BOTTOM_LIMIT) {
    doc.addPage();
    y = MARGIN + 10;
  }

  const rightX = PAGE_WIDTH - MARGIN - 170;
  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(COLOR_TEXT_DARK)
    .text(
      `Jepara, ${formatInJakarta(generatedAt, "dd MMMM yyyy")}`,
      rightX,
      y,
      { width: 170, align: "center" }
    )
    .text("Pimpinan Rapat / Sekretaris,", rightX, y + 13, {
      width: 170,
      align: "center",
    });

  doc
    .moveTo(rightX + 20, y + 66)
    .lineTo(rightX + 150, y + 66)
    .strokeColor(COLOR_TEXT_MUTED)
    .lineWidth(0.6)
    .stroke();

  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor(COLOR_TEXT_DARK)
    .text(`( ${generatedBy} )`, rightX, y + 70, {
      width: 170,
      align: "center",
    });
}

function addPageNumbers(doc: PDFKit.PDFDocument) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const prevBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(COLOR_TEXT_MUTED)
      .text(
        `Halaman ${i - range.start + 1} dari ${range.count}`,
        MARGIN,
        PAGE_HEIGHT - 28,
        {
          width: CONTENT_WIDTH,
          align: "right",
          lineBreak: false,
        }
      );
    doc.page.margins.bottom = prevBottomMargin;
  }
}
