import "server-only";
import ExcelJS from "exceljs";
import { batchFileStem, type BatchReport } from "@/lib/reports/batch";
import { buildBatchSheet, SHEET_COLORS, SHEET_FONT, type SheetCell } from "@/lib/reports/batch-sheet";
import { PACIFIC_LOGO_HEIGHT, PACIFIC_LOGO_PNG_BASE64, PACIFIC_LOGO_WIDTH } from "@/lib/reports/pacific-logo";

// Batch Details Report as an .xlsx workbook: one sheet in the plant's
// "Quartz Plant – Production / Cycle & Material Consumption Record" format,
// drawn cell for cell from the grid in lib/reports/batch-sheet (the same grid
// as the screen and the PDF). Quantities are real numbers in kg; Per Mixer
// weight, Total Consumption, the totals, the pigment total and the Average are
// formulas (with their results stored), so the sheet recalculates if edited.

const argb = (hex: string) => `FF${hex}`;
const edge = { style: "thin" as const, color: { argb: argb(SHEET_COLORS.border) } };
const BORDER: Partial<ExcelJS.Borders> = { top: edge, left: edge, bottom: edge, right: edge };

function fontSize(c: SheetCell): number {
  if (c.size === "company") return SHEET_FONT.company;
  if (c.size === "title") return SHEET_FONT.title;
  if (c.size === "value") return SHEET_FONT.value;
  if (c.size === "section") return SHEET_FONT.section;
  return SHEET_FONT.body;
}

export function batchReportFileName(r: BatchReport): string {
  return `${batchFileStem(r)}.xlsx`;
}

export function buildBatchReportWorkbook(r: BatchReport): ExcelJS.Workbook {
  const sheet = buildBatchSheet(r);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Pigment ERP";
  wb.created = new Date();

  const ws = wb.addWorksheet(r.batchNumber.replace(/[*?:\\/[\]]/g, "-").slice(0, 31) || "Batch Report", {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: sheet.colCount > 12 ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    },
  });
  sheet.widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  sheet.heights.forEach((h, i) => (ws.getRow(i + 1).height = h));

  for (const c of sheet.cells) {
    const top = c.row + 1;
    const left = c.col + 1;
    const bottom = top + c.rowSpan - 1;
    const right = left + c.colSpan - 1;
    if (bottom > top || right > left) ws.mergeCells(top, left, bottom, right);

    const cell = ws.getCell(top, left);
    if (c.formula) cell.value = { formula: c.formula, result: c.value ?? "" } as ExcelJS.CellFormulaValue;
    else if (c.value !== null) cell.value = c.value;

    // Every cell of a merged range gets the style, so its border and fill are whole.
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const x = ws.getCell(row, col);
        x.font = {
          name: "Calibri",
          size: fontSize(c),
          bold: !!c.bold,
          italic: !!c.italic,
          color: { argb: argb(c.color ? SHEET_COLORS[c.color] : SHEET_COLORS.ink) },
        };
        x.alignment = { horizontal: c.align, vertical: "middle", wrapText: true };
        if (c.fill) x.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(SHEET_COLORS[c.fill]) } };
        x.border = BORDER;
      }
    }
  }

  // The logo, centred in the merged A1:B2 cell.
  if (sheet.cells.some((c) => c.logo)) {
    const height = 54;
    const width = Math.round((height * PACIFIC_LOGO_WIDTH) / PACIFIC_LOGO_HEIGHT);
    const image = wb.addImage({ base64: PACIFIC_LOGO_PNG_BASE64, extension: "png" });
    ws.addImage(image, { tl: { col: 0.25, row: 0.12 }, ext: { width, height }, editAs: "oneCell" });
  }

  ws.pageSetup.printArea = `A1:${ws.getColumn(sheet.colCount).letter}${sheet.rowCount}`;
  return wb;
}
