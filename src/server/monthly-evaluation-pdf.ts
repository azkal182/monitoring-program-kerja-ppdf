import PDFDocument from "pdfkit/js/pdfkit.standalone";
import { formatInJakarta } from "@/lib/timezone";
import type {
  EvaluationDivisionRow,
  EvaluationSessionItem,
} from "@/server/monthly-evaluation";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export interface MonthlyEvaluationPdfInput {
  periodName: string;
  year: number;
  month: number;
  isLocked: boolean;
  overall: {
    totalSchedules: number;
    executedValid: number;
    executionRate: number;
    punctualityRate: number;
    lateCount: number;
    avgLateMinutes: number;
    targetAchievementRate: number;
    verifiedCount: number;
    invalidCount: number;
    issueCount: number;
  };
  divisions: EvaluationDivisionRow[];
  issues: EvaluationSessionItem[];
  generatedBy: string;
  generatedAt: Date;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 54;

const COLOR_PRIMARY = "#0d9488";
const COLOR_DARK = "#111827";
const COLOR_MUTED = "#4b5563";
const COLOR_BORDER = "#d1d5db";
const COLOR_ZEBRA = "#f9fafb";

export async function renderMonthlyEvaluationPdf(
  input: MonthlyEvaluationPdfInput
): Promise<Buffer> {
  const monthLabel = `${MONTH_NAMES[input.month - 1] ?? input.month} ${input.year}`;
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
    info: {
      Title: `Evaluasi Bulanan Program Kerja — ${monthLabel}`,
      Author: input.generatedBy,
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  // Header Banner
  doc.rect(MARGIN, MARGIN, CONTENT_WIDTH, 54).fill(COLOR_PRIMARY);
  doc
    .fillColor("#ffffff")
    .font("Helvetica-Bold")
    .fontSize(13)
    .text(
      `LAPORAN EVALUASI BULANAN PROGRAM KERJA`,
      MARGIN + 14,
      MARGIN + 11,
      { width: CONTENT_WIDTH - 28 }
    );
  doc
    .font("Helvetica")
    .fontSize(9)
    .text(
      `Periode: ${input.periodName}  •  Bulan: ${monthLabel}  •  Status: ${input.isLocked ? "Tutup Buku (Final)" : "Berjalan"}`,
      MARGIN + 14,
      MARGIN + 30,
      { width: CONTENT_WIDTH - 28 }
    );

  let y = MARGIN + 68;

  // 4-Pillar Summary Box
  const boxWidth = (CONTENT_WIDTH - 18) / 4;
  const kpis = [
    {
      label: "Keterlaksanaan",
      value: `${input.overall.executionRate}%`,
      sub: `${input.overall.executedValid}/${input.overall.totalSchedules} jadwal`,
    },
    {
      label: "Ketepatan Waktu",
      value: `${input.overall.punctualityRate}%`,
      sub: `${input.overall.lateCount} telat (rata ${input.overall.avgLateMinutes}m)`,
    },
    {
      label: "Capaian Target",
      value: `${input.overall.targetAchievementRate}%`,
      sub: "Rata-rata 4 metode",
    },
    {
      label: "Kendala / Tidak Valid",
      value: `${input.overall.issueCount} / ${input.overall.invalidCount}`,
      sub: `${input.overall.verifiedCount} terverifikasi`,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = MARGIN + idx * (boxWidth + 6);
    doc
      .roundedRect(x, y, boxWidth, 48, 4)
      .fillAndStroke("#f0fdfa", "#99f6e4");
    doc
      .fillColor(COLOR_MUTED)
      .font("Helvetica")
      .fontSize(7.5)
      .text(kpi.label, x + 8, y + 7, { width: boxWidth - 16 });
    doc
      .fillColor(COLOR_DARK)
      .font("Helvetica-Bold")
      .fontSize(13)
      .text(kpi.value, x + 8, y + 18, { width: boxWidth - 16 });
    doc
      .fillColor(COLOR_MUTED)
      .font("Helvetica")
      .fontSize(7)
      .text(kpi.sub, x + 8, y + 35, { width: boxWidth - 16 });
  });

  y += 62;

  // Section 1: Perbandingan Antar Divisi
  doc
    .fillColor(COLOR_DARK)
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .text("1. Rekap Evaluasi per Divisi", MARGIN, y);
  y += 16;

  const cols = [
    { label: "No", w: 24, align: "center" as const },
    { label: "Divisi / Kabinet", w: 155, align: "left" as const },
    { label: "Jadwal", w: 46, align: "center" as const },
    { label: "Terlaksana", w: 60, align: "center" as const },
    { label: "Tepat Waktu", w: 64, align: "center" as const },
    { label: "Target", w: 52, align: "center" as const },
    { label: "Telat", w: 42, align: "center" as const },
    { label: "Invalid", w: 40, align: "center" as const },
    { label: "Kendala", w: 40, align: "center" as const },
  ];

  const drawTableHeader = () => {
    doc.rect(MARGIN, y, CONTENT_WIDTH, 20).fill("#e2e8f0");
    let cx = MARGIN;
    doc.fillColor(COLOR_DARK).font("Helvetica-Bold").fontSize(7.5);
    for (const c of cols) {
      doc.text(c.label, cx + 3, y + 6, { width: c.w - 6, align: c.align });
      cx += c.w;
    }
    y += 20;
  };

  drawTableHeader();

  input.divisions.forEach((div, idx) => {
    if (y + 20 > BOTTOM_LIMIT) {
      doc.addPage();
      y = MARGIN;
      drawTableHeader();
    }

    if (idx % 2 === 1) {
      doc.rect(MARGIN, y, CONTENT_WIDTH, 20).fill(COLOR_ZEBRA);
    }
    doc
      .strokeColor(COLOR_BORDER)
      .lineWidth(0.5)
      .moveTo(MARGIN, y + 20)
      .lineTo(MARGIN + CONTENT_WIDTH, y + 20)
      .stroke();

    const rowValues = [
      String(idx + 1),
      div.divisionName,
      `${div.executedValid}/${div.totalSchedules}`,
      `${div.executionRate}%`,
      `${div.punctualityRate}%`,
      `${div.targetAchievementRate}%`,
      `${div.lateCount}x`,
      String(div.invalidCount),
      String(div.issueCount),
    ];

    let cx = MARGIN;
    doc.fillColor(COLOR_DARK).font("Helvetica").fontSize(8);
    rowValues.forEach((val, cIdx) => {
      doc.text(val, cx + 3, y + 6, {
        width: cols[cIdx].w - 6,
        align: cols[cIdx].align,
        ellipsis: true,
        lineBreak: false,
      });
      cx += cols[cIdx].w;
    });

    y += 20;
  });

  // Section 2: Daftar Kendala & Catatan Evaluasi
  if (input.issues.length > 0) {
    y += 18;
    if (y + 40 > BOTTOM_LIMIT) {
      doc.addPage();
      y = MARGIN;
    }

    doc
      .fillColor(COLOR_DARK)
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .text(
        `2. Catatan Kendala & Laporan Tidak Valid (${input.issues.length})`,
        MARGIN,
        y
      );
    y += 16;

    for (const item of input.issues.slice(0, 40)) {
      if (y + 38 > BOTTOM_LIMIT) {
        doc.addPage();
        y = MARGIN;
      }

      const dateStr = formatInJakarta(item.scheduleDate, "dd MMM yyyy");
      doc
        .fillColor(COLOR_DARK)
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text(
          `• ${item.programName} (${item.divisionName}) — ${dateStr}`,
          MARGIN,
          y,
          { width: CONTENT_WIDTH }
        );
      y += 12;

      const noteLines = [
        item.issueNote ? `Kendala: ${item.issueNote}` : null,
        item.followUpNote ? `Tindak Lanjut: ${item.followUpNote}` : null,
        item.verificationStatus === "INVALID"
          ? `Tidak Valid: ${item.verificationNote || "Ditolak Admin"}`
          : null,
      ]
        .filter(Boolean)
        .join("  |  ");

      doc
        .fillColor(COLOR_MUTED)
        .font("Helvetica")
        .fontSize(8)
        .text(noteLines || "-", MARGIN + 10, y, {
          width: CONTENT_WIDTH - 10,
        });
      y += 18;
    }
  }

  // Footer with page numbers
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i);
    doc
      .fillColor(COLOR_MUTED)
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        `Dicetak oleh ${input.generatedBy} • ${formatInJakarta(input.generatedAt, "dd MMM yyyy HH:mm")} WIB`,
        MARGIN,
        PAGE_HEIGHT - 30,
        { width: CONTENT_WIDTH * 0.7 }
      )
      .text(
        `Halaman ${i + 1} dari ${pages.count}`,
        MARGIN + CONTENT_WIDTH * 0.7,
        PAGE_HEIGHT - 30,
        { width: CONTENT_WIDTH * 0.3, align: "right" }
      );
  }

  doc.end();
  return done;
}
