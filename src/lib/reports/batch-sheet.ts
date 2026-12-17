// The Batch Details Report as one grid of cells, laid out like the plant's
// "Quartz Plant – Production / Cycle & Material Consumption Record" sheet.
// The screen (components/reports/BatchReportView), the Excel workbook
// (lib/reports/batch-excel) and the PDF (lib/pdf/batch-report) all draw this
// same grid, so the three always match: same rows, columns, merged cells,
// fills and numbers.
//
// Columns: A Material Type · B Size · C Material / Grit Name · one per mixer
// (M1 … M4, more when used, Roy) · Per Mixer weight · Total Consumption ·
// Unit · Remark. Rows and positions are 0-based; Excel adds 1.

import { format, parseISO } from "date-fns";
import { round } from "@/lib/formula/calc";
import type { BatchMaterialRow, BatchPigmentRow, BatchReport } from "@/lib/reports/batch";

export type SheetFill = "company" | "title" | "label" | "section" | "header" | "yellow" | "red" | "bar" | "side";
export type SheetColor = "navy" | "red" | "white" | "grey";

export interface SheetCell {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  value: string | number | null;
  /** For Excel: the formula (A1 references, no "="); `value` is its result. */
  formula?: string;
  fill?: SheetFill;
  color?: SheetColor;
  bold?: boolean;
  italic?: boolean;
  align: "left" | "center" | "right";
  /** Bigger text: the company name, the sheet title, the header values. */
  size?: "company" | "title" | "value" | "section";
  /** Decimal places a number is shown to (default 3). */
  dp?: number;
  /** The Pacific Surfaces logo goes here. */
  logo?: boolean;
}

export interface BatchSheet {
  /** Column widths in Excel character units. */
  widths: number[];
  /** Row heights in points. */
  heights: number[];
  cells: SheetCell[];
  rowCount: number;
  colCount: number;
}

/** Hex colours (no "#"), shared by the three renderers. */
export const SHEET_COLORS: Record<SheetFill | SheetColor | "border" | "ink", string> = {
  company: "5B9BD5",
  title: "92D050",
  label: "DCE6F1",
  section: "D8E4BC",
  header: "DCE6F1",
  yellow: "FFFF00",
  red: "FF0000",
  bar: "9BBB59",
  side: "EBF1DE",
  navy: "1F3864",
  white: "FFFFFF",
  grey: "595959",
  border: "7F7F7F",
  ink: "000000",
};

/** Font sizes in points. */
export const SHEET_FONT = { body: 10, value: 13, company: 14, title: 12, section: 12 } as const;

export const COMPANY_NAME = "PACIFIC ENGINEERED SURFACES PVT LTD";
export const SHEET_TITLE = "QUARTZ PLANT – PRODUCTION / CYCLE & MATERIAL CONSUMPTION RECORD";

/** A number as the sheet shows it: up to `dp` decimals, no thousands separator. */
export function sheetNumber(v: number, dp = 3): string {
  return String(round(v, dp));
}

/** A cell's text for the screen and the PDF. */
export function cellText(c: SheetCell): string {
  if (c.value === null) return "";
  return typeof c.value === "number" ? sheetNumber(c.value, c.dp) : c.value;
}

const colName = (n: number) => {
  let s = "";
  for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
/** 0-based (row, col) → "D11". */
const ref = (row: number, col: number) => `${colName(col)}${row + 1}`;

export function buildBatchSheet(r: BatchReport): BatchSheet {
  const n = r.columns.length;
  const MIX = 3; // first mixer column (D)
  const PER = MIX + n; // Per Mixer weight (I)
  const TOT = PER + 1; // Total Consumption (J)
  const UNIT = TOT + 1; // K
  const REM = UNIT + 1; // L
  const colCount = REM + 1;

  const cells: SheetCell[] = [];
  const heights: number[] = [];
  const put = (c: Partial<SheetCell> & Pick<SheetCell, "row" | "col">) =>
    cells.push({ rowSpan: 1, colSpan: 1, value: null, align: "center", ...c });

  // ---- 1–2: logo, company, sheet title -------------------------------------
  put({ row: 0, col: 0, rowSpan: 2, colSpan: 2, logo: true });
  put({ row: 0, col: 2, colSpan: colCount - 2, value: COMPANY_NAME, fill: "company", color: "navy", bold: true, italic: true, size: "company" });
  put({ row: 1, col: 2, colSpan: colCount - 2, value: SHEET_TITLE, fill: "title", color: "navy", bold: true, italic: true, size: "title" });
  heights.push(26, 24);

  // ---- 3–8: batch information ----------------------------------------------
  const day = format(parseISO(r.date), "dd/MM/yyyy");
  const totalRow = 10 + r.materialRows.length + r.pigmentRows.length + r.otherRows.length;
  const slab = (v: number | undefined) => (v === undefined ? null : v);
  const info: [string, string | number | null, string, string | number | null, Partial<SheetCell>?][] = [
    ["Date", day, "L O C No", r.locNumber],
    ["Slab Name", r.designName, "Cycle Start Date and time", r.cycleStart || null],
    ["Batch No.", r.batchNumber, "Cycle End Date & Time", r.cycleEnd || null],
    ["Total Cycle Running", r.totalCycles, "Start Slab No", slab(r.slabs?.start)],
    ["Total Mixer Running", r.mixerCount, "Stop Slab No", slab(r.slabs?.stop)],
    [
      "Average",
      r.averageKg,
      "Total Slab",
      slab(r.slabs?.total),
      // Average = Total Consumption ÷ Total Slab.
      r.averageKg === null ? {} : { formula: `IFERROR(${ref(totalRow, TOT)}/${ref(7, TOT)},"")`, dp: 4 },
    ],
  ];
  info.forEach(([label, value, label2, value2, extra], i) => {
    const row = 2 + i;
    put({ row, col: 0, value: label, fill: "label" });
    put({ row, col: 1, colSpan: PER - 1, value, size: "value", ...extra });
    put({ row, col: PER, value: label2, fill: "label" });
    put({ row, col: TOT, colSpan: colCount - TOT, value: value2, size: "value" });
    heights.push(label2.length > 16 ? 30 : 24);
  });

  // ---- 9–10: section and column headings -----------------------------------
  put({ row: 8, col: 0, colSpan: colCount, value: "MATERIAL / GRIT / CHEMICAL CONSUMPTION", fill: "section", bold: true, size: "section" });
  heights.push(20);
  const heads = ["Material Type", "Size", "Material / Grit Name", ...r.columns, "Per Mixer weight", "TOTAL CONSUMPTION", "Unit", "Remark"];
  heads.forEach((h, col) => put({ row: 9, col, value: h, fill: "header", bold: true, ...(col === TOT ? { color: "red" as const } : {}) }));
  heights.push(34);

  // ---- 11…: one row per material, pigment and other ------------------------
  let row = 10;
  /** Mixer cells, Per Mixer weight (= the mixers' sum) and Total Consumption. */
  const amounts = (x: BatchMaterialRow | BatchPigmentRow, weighed: boolean) => {
    x.perMixer.forEach((v, i) => put({ row, col: MIX + i, value: v }));
    put({ row, col: PER, value: x.totalKg, formula: `SUM(${ref(row, MIX)}:${ref(row, PER - 1)})`, ...(weighed ? { fill: "yellow" as const } : {}) });
    put({ row, col: TOT, value: x.totalKg, formula: ref(row, PER) });
    put({ row, col: UNIT, value: "kg", bold: true });
    put({ row, col: REM });
    heights.push(17);
  };
  const material = (m: BatchMaterialRow) => {
    put({ row, col: 0, value: m.type, fill: "label" });
    put({ row, col: 1, value: m.size || null, ...(m.percent ? { fill: "yellow" as const } : {}) });
    put({ row, col: 2, value: m.name || null });
    amounts(m, !m.percent && m.type !== "Other");
    row++;
  };

  r.materialRows.forEach(material);

  // Pigment / Colour: the label and the pigments' total span every pigment row.
  const firstPigment = row;
  const lastPigment = row + r.pigmentRows.length - 1;
  put({ row, col: 0, rowSpan: r.pigmentRows.length, value: "Pigment / Colour", fill: "label" });
  put({
    row,
    col: 1,
    rowSpan: r.pigmentRows.length,
    value: r.pigmentTotalKg,
    formula: `SUM(${ref(firstPigment, PER)}:${ref(lastPigment, PER)})`,
    fill: "yellow",
  });
  for (const p of r.pigmentRows) {
    put({ row, col: 2, value: p.name || null });
    amounts(p, false);
    row++;
  }

  r.otherRows.forEach(material);

  // Totals
  const lastItem = row - 1;
  put({ row, col: 0, colSpan: 2, value: "TOTAL MATERIAL USED", fill: "label", bold: true });
  put({ row, col: 2, value: "Total", fill: "red", color: "white", bold: true });
  r.columnTotals.forEach((v, i) =>
    put({ row, col: MIX + i, value: v, formula: `SUM(${ref(10, MIX + i)}:${ref(lastItem, MIX + i)})`, fill: "red", color: "white", bold: true }),
  );
  put({ row, col: PER, value: r.totalKg, formula: `SUM(${ref(10, PER)}:${ref(lastItem, PER)})`, fill: "red", color: "white", bold: true });
  put({ row, col: TOT, value: r.totalKg, formula: `SUM(${ref(10, TOT)}:${ref(lastItem, TOT)})`, fill: "red", color: "white", bold: true });
  put({ row, col: UNIT, value: "kg", bold: true });
  put({ row, col: REM });
  heights.push(19);
  row++;

  // ---- Pigment / Colour, mixer-wise ----------------------------------------
  const barSpan = Math.min(6, colCount);
  put({ row, col: 0, colSpan: barSpan, value: "Pigment / Colour", fill: "bar", bold: true, size: "section" });
  if (colCount > barSpan) put({ row, col: barSpan, colSpan: colCount - barSpan });
  heights.push(19);
  row++;
  for (const m of r.mixerPigments) {
    put({ row, col: 0, value: m.label, fill: "side", align: "left", bold: true });
    put({ row, col: 1, colSpan: colCount - 1, value: m.text || null });
    heights.push(m.text.length > 150 ? 32 : 18);
    row++;
  }

  // ---- Vein ----------------------------------------------------------------
  put({ row, col: 0, rowSpan: 2, value: "Vein", fill: "side", bold: true });
  (
    [
      ["ROBO", r.veinRobo],
      ["Distributor", r.veinDistributor],
    ] as const
  ).forEach(([label, value]) => {
    put({ row, col: 1, colSpan: 2, value: label, bold: true });
    put({ row, col: MIX, colSpan: colCount - MIX, value });
    heights.push(20);
    row++;
  });

  // ---- Signatures ----------------------------------------------------------
  for (const label of ["Supervisor Signature:", "Approved By:"]) {
    put({ row, col: 0 });
    put({ row, col: 1, colSpan: colCount - 1, value: label, align: "left", bold: true });
    heights.push(30);
    row++;
  }

  // Mixer columns fit a total such as 12345.678; Total Consumption fits its heading.
  const widths = [20, 11, 19, ...r.columns.map(() => 9.5), 13, 16.5, 6, 10];
  return { widths, heights, cells, rowCount: row, colCount };
}
