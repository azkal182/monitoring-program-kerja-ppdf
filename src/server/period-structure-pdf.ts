import PDFDocument from "pdfkit/js/pdfkit.standalone";
import { formatInJakarta } from "@/lib/timezone";

export interface StructureMemberRow {
  nis: string;
  nama: string;
  alamat: string;
}

export interface StructureCabinetBlock {
  name: string;
  hasMembers: boolean;
  memberQuota: number | null;
  headName: string | null;
  headNis: string | null;
  members: StructureMemberRow[];
}

export interface PeriodStructurePdfInput {
  periodName: string;
  cabinets: StructureCabinetBlock[];
  generatedBy: string;
  generatedAt: Date;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 52;

const COLOR_PRIMARY = "#0d9488";
const COLOR_PRIMARY_DARK = "#0f766e";
const COLOR_TEXT_DARK = "#111827";
const COLOR_TEXT_MUTED = "#4b5563";
const COLOR_BORDER = "#d1d5db";
const COLOR_ZEBRA = "#f9fafb";
const COLOR_OVER_QUOTA_BG = "#fef3c7"; // Amber 100
const COLOR_OVER_QUOTA_BORDER = "#f59e0b"; // Amber 500
const COLOR_OVER_QUOTA_TEXT = "#92400e"; // Amber 800
const COLOR_EMPTY_SLOT_BG = "#ffffff";

const COL_NO = 30;
const COL_NIS = 96;
const COL_NAMA = 165;
const COL_ALAMAT = CONTENT_WIDTH - COL_NO - COL_NIS - COL_NAMA; // 232.28

export async function renderPeriodStructurePdf({
  periodName,
  cabinets,
  generatedBy,
  generatedAt,
}: PeriodStructurePdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: `Struktur Kepengurusan — ${periodName}`,
      Author: generatedBy,
      Subject: "Daftar Struktur Kepengurusan & Kuota Anggota",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  const totalMembers = cabinets.reduce((sum, c) => sum + c.members.length, 0);
  const totalQuota = cabinets.reduce(
    (sum, c) => sum + (c.hasMembers && c.memberQuota ? c.memberQuota : 0),
    0
  );
  const overQuotaCabinets = cabinets.filter(
    (c) => c.hasMembers && c.memberQuota !== null && c.members.length > c.memberQuota
  ).length;

  drawHeader(
    doc,
    periodName,
    cabinets.length,
    totalMembers,
    totalQuota,
    overQuotaCabinets,
    generatedBy,
    generatedAt
  );

  let y = doc.y;

  cabinets.forEach((cabinet, cabIdx) => {
    y = drawCabinetSection(doc, cabinet, cabIdx + 1, y);
    y += 14;
  });

  addPageNumbers(doc);
  doc.end();

  return done;
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  periodName: string,
  totalCabinets: number,
  totalMembers: number,
  totalQuota: number,
  overQuotaCabinets: number,
  generatedBy: string,
  generatedAt: Date
) {
  doc
    .font("Helvetica-Bold")
    .fontSize(15)
    .fillColor(COLOR_PRIMARY_DARK)
    .text("DAFTAR STRUKTUR KEPENGURUSAN", MARGIN, 32, {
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

  doc.y = yLine + 12;

  doc
    .font("Helvetica-Bold")
    .fontSize(9)
    .fillColor(COLOR_TEXT_DARK)
    .text("Periode: ", MARGIN, doc.y, { continued: true })
    .font("Helvetica")
    .fillColor(COLOR_PRIMARY_DARK)
    .text(
      `${periodName}  •  ${totalCabinets} Kabinet  •  ${totalMembers} Anggota Aktif${
        totalQuota > 0 ? ` (Total Target Kuota: ${totalQuota})` : ""
      }`
    );

  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor(COLOR_TEXT_DARK)
    .text("Dicetak pada: ", MARGIN, doc.y + 3, { continued: true })
    .font("Helvetica")
    .fillColor(COLOR_TEXT_MUTED)
    .text(
      `${formatInJakarta(generatedAt, "dd MMM yyyy, HH:mm")} WIB oleh ${generatedBy} (Tanpa Ketua Pondok)`
    );

  // Legend for over-quota yellow highlight & empty quota slots
  const legendY = doc.y + 8;
  doc
    .rect(MARGIN, legendY, 10, 10)
    .fillColor(COLOR_OVER_QUOTA_BG)
    .fill()
    .rect(MARGIN, legendY, 10, 10)
    .strokeColor(COLOR_OVER_QUOTA_BORDER)
    .lineWidth(0.75)
    .stroke();

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(COLOR_OVER_QUOTA_TEXT)
    .text(
      `Warna kuning menandakan anggota melebihi target kuota${
        overQuotaCabinets > 0 ? ` (${overQuotaCabinets} kabinet)` : ""
      }. Baris kosong bernomor menandakan kuota yang belum terisi.`,
      MARGIN + 15,
      legendY + 1,
      { width: CONTENT_WIDTH - 15 }
    );

  doc.y = legendY + 20;
}

function drawCabinetBanner(
  doc: PDFKit.PDFDocument,
  cabinet: StructureCabinetBlock,
  number: number,
  y: number
): number {
  const isOverQuota =
    cabinet.hasMembers &&
    cabinet.memberQuota !== null &&
    cabinet.members.length > cabinet.memberQuota;

  const bannerHeight = 34;
  doc
    .rect(MARGIN, y, CONTENT_WIDTH, bannerHeight)
    .fillColor(isOverQuota ? COLOR_OVER_QUOTA_BG : "#f0fdfa")
    .fill()
    .rect(MARGIN, y, CONTENT_WIDTH, bannerHeight)
    .strokeColor(isOverQuota ? COLOR_OVER_QUOTA_BORDER : COLOR_PRIMARY)
    .lineWidth(0.8)
    .stroke();

  const quotaLabel = !cabinet.hasMembers
    ? "Tanpa Anggota"
    : cabinet.memberQuota !== null
      ? `Anggota: ${cabinet.members.length} / Target ${cabinet.memberQuota}${
          isOverQuota ? " (MELEBIHI KUOTA)" : ""
        }`
      : `Anggota: ${cabinet.members.length}`;

  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(isOverQuota ? COLOR_OVER_QUOTA_TEXT : COLOR_PRIMARY_DARK)
    .text(`${number}. ${cabinet.name}`, MARGIN + 8, y + 6, {
      width: CONTENT_WIDTH - 190,
      ellipsis: true,
      lineBreak: false,
    });

  doc
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .fillColor(isOverQuota ? COLOR_OVER_QUOTA_TEXT : COLOR_PRIMARY_DARK)
    .text(quotaLabel, MARGIN + CONTENT_WIDTH - 185, y + 7, {
      width: 177,
      align: "right",
      lineBreak: false,
    });

  const headText = cabinet.headName
    ? `Ketua Kabinet: ${cabinet.headName}${cabinet.headNis ? ` (NIS: ${cabinet.headNis})` : ""}`
    : "Ketua Kabinet: Belum ditentukan";

  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(COLOR_TEXT_DARK)
    .text(headText, MARGIN + 8, y + 20, {
      width: CONTENT_WIDTH - 16,
      ellipsis: true,
      lineBreak: false,
    });

  return y + bannerHeight;
}

function drawMemberTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  const h = 20;
  doc
    .rect(MARGIN, y, CONTENT_WIDTH, h)
    .fillColor(COLOR_PRIMARY_DARK)
    .fill();

  doc.font("Helvetica-Bold").fontSize(8).fillColor("#ffffff");
  let x = MARGIN;
  doc.text("No", x + 4, y + 6, {
    width: COL_NO - 8,
    align: "center",
    lineBreak: false,
  });
  x += COL_NO;
  doc.text("NIS", x + 5, y + 6, { width: COL_NIS - 10, lineBreak: false });
  x += COL_NIS;
  doc.text("Nama Anggota", x + 5, y + 6, {
    width: COL_NAMA - 10,
    lineBreak: false,
  });
  x += COL_NAMA;
  doc.text("Alamat / Keterangan", x + 5, y + 6, {
    width: COL_ALAMAT - 10,
    lineBreak: false,
  });

  return y + h;
}

function drawCabinetSection(
  doc: PDFKit.PDFDocument,
  cabinet: StructureCabinetBlock,
  number: number,
  startY: number
): number {
  let y = startY;

  // Ensure banner + header + at least 1 row stay together on a page
  if (y + 82 > BOTTOM_LIMIT) {
    doc.addPage();
    y = MARGIN;
  }

  y = drawCabinetBanner(doc, cabinet, number, y);

  if (!cabinet.hasMembers) {
    const rowH = 20;
    doc
      .rect(MARGIN, y, CONTENT_WIDTH, rowH)
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.5)
      .stroke();
    doc
      .font("Helvetica-Oblique")
      .fontSize(8)
      .fillColor(COLOR_TEXT_MUTED)
      .text(
        "Kabinet ini tidak memiliki anggota bawahan (hanya Ketua Kabinet).",
        MARGIN + 8,
        y + 6,
        { width: CONTENT_WIDTH - 16 }
      );
    return y + rowH;
  }

  y = drawMemberTableHeader(doc, y);

  const targetCount =
    cabinet.memberQuota !== null
      ? Math.max(cabinet.memberQuota, cabinet.members.length)
      : cabinet.members.length;

  if (targetCount === 0) {
    const rowH = 22;
    doc
      .rect(MARGIN, y, CONTENT_WIDTH, rowH)
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.5)
      .stroke();
    doc
      .font("Helvetica-Oblique")
      .fontSize(8)
      .fillColor(COLOR_TEXT_MUTED)
      .text("Belum ada anggota ditetapkan.", MARGIN + 8, y + 7, {
        width: CONTENT_WIDTH - 16,
        align: "center",
      });
    return y + rowH;
  }

  for (let i = 0; i < targetCount; i++) {
    const member = cabinet.members[i] ?? null;
    const isOverQuotaRow =
      cabinet.memberQuota !== null && i >= cabinet.memberQuota;

    const nisText = member ? member.nis : "";
    const namaText = member ? member.nama : "";
    const alamatText = member
      ? isOverQuotaRow
        ? `${member.alamat || "-"} [Melebihi Kuota]`
        : member.alamat || "-"
      : "";

    doc.font("Helvetica").fontSize(8.2);
    const padY = 5;
    const hNama = namaText
      ? doc.heightOfString(namaText, { width: COL_NAMA - 10 })
      : 10;
    const hAlamat = alamatText
      ? doc.heightOfString(alamatText, { width: COL_ALAMAT - 10 })
      : 10;
    const rowH = Math.max(20, Math.max(hNama, hAlamat) + padY * 2);

    if (y + rowH > BOTTOM_LIMIT) {
      doc.addPage();
      y = MARGIN;
      // Repeat mini continuation banner + table header on new page
      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor(COLOR_PRIMARY_DARK)
        .text(`${number}. ${cabinet.name} (lanjutan)`, MARGIN, y);
      y += 14;
      y = drawMemberTableHeader(doc, y);
    }

    // Row fill
    if (isOverQuotaRow) {
      doc
        .rect(MARGIN, y, CONTENT_WIDTH, rowH)
        .fillColor(COLOR_OVER_QUOTA_BG)
        .fill();
    } else if (!member) {
      doc
        .rect(MARGIN, y, CONTENT_WIDTH, rowH)
        .fillColor(COLOR_EMPTY_SLOT_BG)
        .fill();
    } else if (i % 2 === 1) {
      doc
        .rect(MARGIN, y, CONTENT_WIDTH, rowH)
        .fillColor(COLOR_ZEBRA)
        .fill();
    }

    // Row border + vertical cell dividers
    doc
      .rect(MARGIN, y, CONTENT_WIDTH, rowH)
      .strokeColor(isOverQuotaRow ? COLOR_OVER_QUOTA_BORDER : COLOR_BORDER)
      .lineWidth(0.5)
      .stroke();

    const colXs = [
      MARGIN + COL_NO,
      MARGIN + COL_NO + COL_NIS,
      MARGIN + COL_NO + COL_NIS + COL_NAMA,
    ];
    for (const cx of colXs) {
      doc
        .moveTo(cx, y)
        .lineTo(cx, y + rowH)
        .strokeColor(isOverQuotaRow ? COLOR_OVER_QUOTA_BORDER : COLOR_BORDER)
        .lineWidth(0.4)
        .stroke();
    }

    let x = MARGIN;
    doc
      .font("Helvetica")
      .fontSize(8.2)
      .fillColor(isOverQuotaRow ? COLOR_OVER_QUOTA_TEXT : COLOR_TEXT_DARK);

    doc.text(String(i + 1), x + 4, y + padY, {
      width: COL_NO - 8,
      align: "center",
    });
    x += COL_NO;

    if (member) {
      doc.text(nisText, x + 5, y + padY, { width: COL_NIS - 10 });
      x += COL_NIS;
      doc
        .font(isOverQuotaRow ? "Helvetica-Bold" : "Helvetica")
        .text(namaText, x + 5, y + padY, { width: COL_NAMA - 10 });
      x += COL_NAMA;
      doc
        .font("Helvetica")
        .fillColor(isOverQuotaRow ? COLOR_OVER_QUOTA_TEXT : COLOR_TEXT_MUTED)
        .text(alamatText, x + 5, y + padY, { width: COL_ALAMAT - 10 });
    }

    y += rowH;
  }

  return y;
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
