// Batch Details Report as a PDF in the plant's "Quartz Plant – Production /
// Cycle & Material Consumption Record" format: the grid from
// lib/reports/batch-sheet (the same one the screen and the Excel export draw)
// as a single bordered table, with the same merged cells, fills and numbers.
// A4 portrait; landscape when more than four regular mixers ran.

import { jsPDF } from "jspdf";
import autoTable, { type CellDef } from "jspdf-autotable";
import { batchFileStem, type BatchReport } from "@/lib/reports/batch";
import { buildBatchSheet, cellText, SHEET_COLORS, SHEET_FONT, type SheetCell } from "@/lib/reports/batch-sheet";
import { PACIFIC_LOGO_DATA_URL, PACIFIC_LOGO_HEIGHT, PACIFIC_LOGO_WIDTH } from "@/lib/reports/pacific-logo";
import { addFooters, pdfText, type RGB } from "@/lib/pdf/document";

const rgb = (hex: string): RGB => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
const SIDE = 24; // page margin, pt
/** Sheet points → PDF points, so a usual batch fits one A4 page. */
const ROW_SCALE = 0.78;
const FONT_SCALE = 0.78;
/** Left and right cell padding, pt. */
const PAD_X = 1.75;

function fontSize(c: SheetCell): number {
  const pt = c.size ? SHEET_FONT[c.size] : SHEET_FONT.body;
  return Math.round(pt * FONT_SCALE * 10) / 10;
}

export function batchReportFileName(r: BatchReport): string {
  return `${batchFileStem(r)}.pdf`;
}

export function buildBatchReportPdf(r: BatchReport): jsPDF {
  const sheet = buildBatchSheet(r);
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: sheet.colCount > 12 ? "landscape" : "portrait", compress: true });
  doc.setProperties({ title: pdfText(`Batch Details Report — ${r.batchNumber}`), subject: "Pigment Department", creator: "Pigment ERP" });

  // Column widths in proportion to the sheet's, across the page.
  const width = doc.internal.pageSize.getWidth() - SIDE * 2;
  const total = sheet.widths.reduce((a, b) => a + b, 0);
  const columnStyles = Object.fromEntries(sheet.widths.map((w, i) => [i, { cellWidth: (w / total) * width }]));

  // autoTable rows: a cell covered by a merge from the left or above is left out.
  const body: CellDef[][] = Array.from({ length: sheet.rowCount }, () => []);
  for (const c of [...sheet.cells].sort((a, b) => a.row - b.row || a.col - b.col)) {
    const rows = sheet.heights.slice(c.row, c.row + c.rowSpan);
    const text = c.logo ? "" : pdfText(cellText(c));
    const fontStyle = c.bold && c.italic ? "bolditalic" : c.bold ? "bold" : c.italic ? "italic" : "normal";
    let size = fontSize(c);
    // A number never wraps: a very large one is set a little smaller to fit.
    if (typeof c.value === "number") {
      const room = sheet.widths.slice(c.col, c.col + c.colSpan).reduce((a, w) => a + (w / total) * width, 0) - PAD_X * 2 - 0.5;
      doc.setFont("helvetica", fontStyle);
      while (size > 5 && (doc.getStringUnitWidth(text) * size) > room) size -= 0.25;
    }
    body[c.row].push({
      content: text,
      colSpan: c.colSpan,
      rowSpan: c.rowSpan,
      styles: {
        halign: c.align,
        fontSize: size,
        fontStyle,
        textColor: rgb(c.color ? SHEET_COLORS[c.color] : SHEET_COLORS.ink),
        fillColor: rgb(c.fill ? SHEET_COLORS[c.fill] : SHEET_COLORS.white),
        minCellHeight: (rows.reduce((a, b) => a + b, 0) * ROW_SCALE) / c.rowSpan,
      },
    });
  }

  autoTable(doc, {
    body,
    startY: SIDE,
    margin: { top: SIDE, left: SIDE, right: SIDE, bottom: 36 },
    tableWidth: width,
    theme: "grid",
    columnStyles,
    styles: {
      font: "helvetica",
      valign: "middle",
      overflow: "linebreak",
      cellPadding: { top: 1.5, bottom: 1.5, left: PAD_X, right: PAD_X },
      lineColor: rgb(SHEET_COLORS.border),
      lineWidth: 0.5,
    },
    rowPageBreak: "avoid",
    // The logo, centred in the merged A1:B2 cell.
    didDrawCell: (h) => {
      if (h.section !== "body" || h.row.index !== 0 || h.column.index !== 0) return;
      const pad = 3;
      const scale = Math.min((h.cell.width - pad * 2) / PACIFIC_LOGO_WIDTH, (h.cell.height - pad * 2) / PACIFIC_LOGO_HEIGHT);
      const w = PACIFIC_LOGO_WIDTH * scale;
      const hgt = PACIFIC_LOGO_HEIGHT * scale;
      doc.addImage(PACIFIC_LOGO_DATA_URL, "PNG", h.cell.x + (h.cell.width - w) / 2, h.cell.y + (h.cell.height - hgt) / 2, w, hgt);
    },
  });

  // Page numbers only when a record runs onto a second page.
  if (doc.getNumberOfPages() > 1) addFooters(doc, `Batch Details Report — ${r.batchNumber}`);
  return doc;
}

/** Builds the PDF and hands it to the browser as a download. */
export function downloadBatchReportPdf(r: BatchReport) {
  buildBatchReportPdf(r).save(batchReportFileName(r));
}
