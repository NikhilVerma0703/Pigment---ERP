import "server-only";
import ExcelJS from "exceljs";
import { format, parseISO } from "date-fns";
import { round } from "@/lib/formula/calc";
import type { BatchReport } from "@/lib/reports/batch";

// Batch Details Report as an .xlsx workbook, built from the same BatchReport
// the screen and the PDF render:
//   "Batch Report"    — batch information, then Materials Consumption with a
//                        numeric column per mixer and a Total Quantity formula;
//   "Pigment Details" — a row per mixer, the original pigments, then one column
//                        per cycle range.
// Quantities are real numbers in kg, kept exact and shown to 3 decimals (as on
// screen), so the sheet can be summed, sorted and filtered and its totals agree
// with the screen; a mixer that used none holds 0, shown as "—".

const BRAND = "FF0F4C5C";
const INK = "FF111827";
const GREY = "FF6B7280";
const LINE = "FFD1D5DB";
const LABEL_FILL = "FFF3F4F6";
const TOTAL_FILL = "FFEAF3F5";
const KG = '#,##0.000;-#,##0.000;"—"';

const edge = { style: "thin" as const, color: { argb: LINE } };
const BORDER: Partial<ExcelJS.Borders> = { top: edge, left: edge, bottom: edge, right: edge };
const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

interface Style {
  font?: Partial<ExcelJS.Font>;
  fill?: ExcelJS.Fill;
  border?: boolean;
  alignment?: Partial<ExcelJS.Alignment>;
  numFmt?: string;
}

function put(ws: ExcelJS.Worksheet, row: number, col: number, value: ExcelJS.CellValue, s: Style = {}) {
  const cell = ws.getCell(row, col);
  cell.value = value;
  cell.font = { name: "Arial", size: 10, color: { argb: INK }, ...s.font };
  if (s.fill) cell.fill = s.fill;
  if (s.border) cell.border = BORDER;
  if (s.alignment) cell.alignment = s.alignment;
  if (s.numFmt) cell.numFmt = s.numFmt;
  return cell;
}

const colName = (n: number) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

function titleBlock(ws: ExcelJS.Worksheet, lastCol: number, title: string, subtitle: string, right?: string) {
  ws.mergeCells(1, 1, 1, right ? lastCol - 1 : lastCol);
  put(ws, 1, 1, title, { font: { bold: true, size: 14, color: { argb: BRAND } }, alignment: { vertical: "middle" } });
  if (right) put(ws, 1, lastCol, right, { font: { size: 9, color: { argb: GREY } }, alignment: { horizontal: "right", vertical: "middle" } });
  ws.getRow(1).height = 24;
  ws.mergeCells(2, 1, 2, lastCol);
  put(ws, 2, 1, subtitle, { font: { size: 9, color: { argb: GREY } } });
}

function sectionTitle(ws: ExcelJS.Worksheet, row: number, text: string) {
  put(ws, row, 1, text, { font: { bold: true, size: 12 } });
  ws.getRow(row).height = 20;
}

function headerRow(ws: ExcelJS.Worksheet, row: number, labels: string[], rightFrom = Infinity) {
  labels.forEach((label, i) =>
    put(ws, row, i + 1, label, {
      font: { bold: true, color: { argb: "FFFFFFFF" } },
      fill: solid(BRAND),
      border: true,
      alignment: { vertical: "middle", wrapText: true, horizontal: i + 1 >= rightFrom ? "right" : "left" },
    }),
  );
  ws.getRow(row).height = 30;
}

function note(ws: ExcelJS.Worksheet, row: number, lastCol: number, text: string) {
  ws.mergeCells(row, 1, row, lastCol);
  put(ws, row, 1, text, { font: { italic: true, size: 9, color: { argb: GREY } } });
}

export function batchReportFileName(r: BatchReport): string {
  return `batch-report_${r.batchNumber.replace(/[^\w.-]+/g, "_")}_${r.date}.xlsx`;
}

export function buildBatchReportWorkbook(r: BatchReport): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Pigment ERP";
  wb.calcProperties.fullCalcOnLoad = true;
  const shownDate = format(parseISO(r.date), "dd MMM yyyy");
  const subtitle = "Pigment ERP · Pigment Department";
  const margins = { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 };

  // ---- Sheet 1: batch information + materials consumption ----------------------
  const ws = wb.addWorksheet("Batch Report", {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins },
    headerFooter: { oddFooter: `&L&8Batch Details Report — ${r.batchNumber}&R&8Page &P of &N` },
  });
  const firstMixer = 4;
  const totalCol = firstMixer + r.mixers.length;
  ws.columns = [{ width: 8 }, { width: 24 }, { width: 18 }, ...r.mixers.map(() => ({ width: 15 })), { width: 18 }];
  titleBlock(ws, totalCol, `Batch Details Report — ${r.batchNumber}`, subtitle, `S.No. ${r.serialNo}`);

  sectionTitle(ws, 4, "Batch Information");
  const info: [string, ExcelJS.CellValue, string?][] = [
    ["Batch Number", r.batchNumber],
    ["Date", new Date(`${r.date}T00:00:00.000Z`), "dd mmm yyyy"],
    ["LOC Number", r.locNumber],
    ["Production / Design Name", r.designName],
    ["Total Number of Cycles Running", r.totalCycles, "0"],
  ];
  const infoRows = (first: number, rows: [string, ExcelJS.CellValue, string?][]) =>
    rows.forEach(([label, value, numFmt], i) => {
      const row = first + i;
      ws.mergeCells(row, 1, row, 2);
      ws.mergeCells(row, 3, row, Math.max(5, totalCol - 2));
      put(ws, row, 1, label, { font: { bold: true, color: { argb: GREY } }, fill: solid(LABEL_FILL), border: true, alignment: { vertical: "middle" } });
      put(ws, row, 3, value, { font: { bold: true }, border: true, alignment: { vertical: "middle", horizontal: "left" }, numFmt });
      ws.getRow(row).height = 18;
    });
  infoRows(5, info);

  // Slab Number Details: rows 12–15; the total is a formula, Stop − Start + 1 + Not Printed.
  sectionTitle(ws, 11, "Slab Number Details");
  const slabRows: [string, ExcelJS.CellValue, string?][] = r.slabs
    ? [
        ["Start Slab Number", r.slabs.start, "0"],
        ["Stop Slab Number", r.slabs.stop, "0"],
        ["Number of Slabs Not Printed", r.slabs.notPrinted, "0"],
        ["Total Number of Slabs", { formula: "C13-C12+1+C14", result: r.slabs.total }, "0"],
      ]
    : [["Slab Numbers", "Not entered (saved before slab details were added)"]];
  infoRows(12, slabRows);

  const materialsTitle = 12 + slabRows.length + 1;
  sectionTitle(ws, materialsTitle, "Materials Consumption Details");
  const head = materialsTitle + 1;
  headerRow(ws, head, ["S.No.", "Material Name", "Material Size", ...r.mixers.map((m) => `${m} (kg)`), "Total Quantity (kg)"], firstMixer);
  ws.pageSetup.printTitlesRow = `${head}:${head}`;

  let row = head + 1;
  let groupStart: number | null = null;
  // A material's S.No. and name span its size rows, as on screen.
  const closeGroup = (end: number) => {
    if (groupStart !== null && end > groupStart) {
      ws.mergeCells(groupStart, 1, end, 1);
      ws.mergeCells(groupStart, 2, end, 2);
    }
  };
  const cellStyle = (horizontal: "left" | "right", bold = false): Style => ({ font: { bold }, border: true, alignment: { vertical: "middle", horizontal } });
  for (const m of r.materialRows) {
    if (m.sno !== null) {
      closeGroup(row - 1);
      groupStart = row;
    }
    put(ws, row, 1, m.sno, cellStyle("left"));
    put(ws, row, 2, m.material || null, cellStyle("left", true));
    put(ws, row, 3, m.size, cellStyle("left"));
    m.perMixer.forEach((v, i) => put(ws, row, firstMixer + i, v ?? 0, { ...cellStyle("right"), numFmt: KG }));
    const sum = round(m.perMixer.reduce<number>((t, v) => t + (v ?? 0), 0), 6);
    put(
      ws,
      row,
      totalCol,
      r.mixers.length > 0 ? { formula: `SUM(${colName(firstMixer)}${row}:${colName(totalCol - 1)}${row})`, result: sum } : 0,
      { ...cellStyle("right", true), numFmt: KG, fill: solid(TOTAL_FILL) },
    );
    ws.getRow(row).height = 18;
    row++;
  }
  closeGroup(row - 1);
  note(ws, row + 1, totalCol, 'All quantities are in kg. Total Quantity is a formula that adds the mixer columns; "—" means that mixer used none.');
  note(ws, row + 2, totalCol, "Catalyst, Cobalt and Silane are calculated from their percentage of each mixer's resin.");

  // ---- Sheet 2: pigment details ------------------------------------------------
  const ps = wb.addWorksheet("Pigment Details", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins },
    headerFooter: { oddFooter: `&L&8Pigment Details — ${r.batchNumber}&R&8Page &P of &N` },
  });
  const pLast = Math.max(2, 2 + r.rangeColumns.length);
  ps.columns = [{ width: 16 }, { width: 44 }, ...r.rangeColumns.map(() => ({ width: 44 }))];
  titleBlock(
    ps,
    pLast,
    `Pigment Details — ${r.batchNumber}`,
    `${r.batchNumber} · ${shownDate} · ${r.locNumber} · ${r.designName} · ${r.totalCycles} cycles${r.slabs ? ` · slabs ${r.slabs.start}–${r.slabs.stop} (${r.slabs.total} total)` : ""}`,
  );
  headerRow(ps, 4, ["Mixer", "Original Pigment Details", ...r.rangeColumns.map((c) => `Cycles ${c}`)]);
  ps.pageSetup.printTitlesRow = "4:4";
  r.pigmentRows.forEach((p, i) => {
    [p.mixer, p.original, ...p.ranges].forEach((v, j) =>
      put(ps, 5 + i, j + 1, v, {
        font: { bold: j === 0, color: { argb: v === "—" ? GREY : INK } },
        border: true,
        alignment: { vertical: "top", wrapText: true },
      }),
    );
  });
  if (r.rangeColumns.length === 0) {
    note(ps, 6 + r.pigmentRows.length, pLast, "Cycle time was not changed for any mixer.");
  }

  return wb;
}
