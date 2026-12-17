// Batch Details Report as a PDF: the same three parts as the screen
// (components/reports/BatchReportView) built from the same BatchReport —
// basic information, Materials Consumption Details and Pigment Details.
// A4 landscape, so the per-mixer and per-cycle-range columns fit.

import { format, parseISO } from "date-fns";
import type { jsPDF } from "jspdf";
import autoTable, { type UserOptions } from "jspdf-autotable";
import { kgText, type BatchReport } from "@/lib/reports/batch";
import {
  addFooters,
  C,
  createReport,
  EMPTY,
  fileSafe,
  headRow,
  infoTiles,
  lastTableY,
  pdfText,
  sectionTitle,
  tableBase,
} from "@/lib/pdf/document";

export function batchReportTitle(r: BatchReport): string {
  return `Batch Details Report — ${r.batchNumber}`;
}

export function batchReportFileName(r: BatchReport): string {
  return `batch-report_${fileSafe(r.batchNumber)}_${r.date}.pdf`;
}

export function buildBatchReportPdf(r: BatchReport): jsPDF {
  const title = batchReportTitle(r);
  const { doc, y: top } = createReport({ orientation: "landscape", title, aside: `S.No. ${r.serialNo}` });
  const base = tableBase();

  // 1. Basic batch information
  let y = infoTiles(doc, top, [
    { label: "Batch Number", value: r.batchNumber, color: C.brand800 },
    { label: "Date", value: format(parseISO(r.date), "dd MMM yyyy") },
    { label: "LOC Number", value: r.locNumber },
    { label: "Production / Design Name", value: r.designName },
    { label: "Total Number of Cycles Running", value: String(r.totalCycles) },
  ]);

  // Slab Number Details
  y = sectionTitle(doc, "Slab Number Details", y + 22);
  if (r.slabs) {
    y = infoTiles(doc, y + 4, [
      { label: "Start Slab Number", value: String(r.slabs.start) },
      { label: "Stop Slab Number", value: String(r.slabs.stop) },
      { label: "Number of Slabs Not Printed", value: String(r.slabs.notPrinted) },
      { label: "Total Number of Slabs", value: `${r.slabs.total} (${r.slabs.printed} printed + ${r.slabs.notPrinted} not printed)`, color: C.brand800 },
    ]);
  } else {
    y = infoTiles(doc, y + 4, [{ label: "Slab Numbers", value: "Not entered (saved before slab details were added)" }]);
  }

  // 2. Materials Consumption Details — a row per material (Grit / Powder: per
  //    size), a column per mixer, then the total.
  const firstMixerCol = 3;
  const totalCol = firstMixerCol + r.mixers.length;
  const denseMaterials = r.mixers.length > 6;
  y = sectionTitle(doc, "Materials Consumption Details", y + 22);
  autoTable(doc, {
    ...base,
    ...(denseMaterials ? dense(base) : {}),
    startY: y,
    head: [headRow(["S.No.", "Material Name", "Material Size", ...r.mixers, "Total Quantity"])],
    body: r.materialRows.map((m) =>
      [m.sno ?? "", m.material, m.size, ...m.perMixer.map(kgText), kgText(m.totalKg)].map(pdfText),
    ),
    columnStyles: {
      0: { cellWidth: denseMaterials ? 32 : 42, textColor: C.gray600 },
      1: { fontStyle: "bold", minCellWidth: 72 },
      2: { textColor: C.gray700, minCellWidth: 54 },
      ...Object.fromEntries(r.mixers.map((_, i) => [firstMixerCol + i, { halign: "right" as const }])),
      [totalCol]: { halign: "right", fontStyle: "bold", fillColor: C.brand50Soft },
    },
    didParseCell: (h) => {
      const col = h.column.index;
      if (h.section === "head") {
        if (col >= firstMixerCol) h.cell.styles.halign = "right";
        if (col === totalCol) {
          h.cell.styles.fillColor = C.brand50;
          h.cell.styles.textColor = C.brand800;
        }
        return;
      }
      if (h.section !== "body") return;
      // An empty mixer or total shows a light "—", as on screen.
      if (col >= firstMixerCol && h.cell.raw === EMPTY) h.cell.styles.textColor = C.gray300;
      // Each material starts with a heavier rule, as on screen.
      if (h.row.index > 0 && r.materialRows[h.row.index]?.sno !== null) {
        h.cell.styles.lineWidth = { top: 1.25, right: 0.5, bottom: 0.5, left: 0.5 };
      }
    },
  });

  // 3. Pigment Details — a row per mixer: the original pigments, then one
  //    column per cycle range when the cycle time changed.
  y = sectionTitle(doc, "Pigment Details", lastTableY(doc) + 24);
  autoTable(doc, {
    ...base,
    ...(r.rangeColumns.length > 4 ? dense(base) : {}),
    startY: y,
    head: [headRow(["Mixer", "Original Pigment Details", ...r.rangeColumns.map((c) => `Cycles ${c}`)])],
    body: r.pigmentRows.map((p) => [p.mixer, p.original, ...p.ranges].map(pdfText)),
    columnStyles: {
      0: { cellWidth: 100, fontStyle: "bold" },
      // The original pigments and every cycle-range column.
      ...Object.fromEntries(Array.from({ length: r.rangeColumns.length + 1 }, (_, i) => [i + 1, { textColor: C.gray800 }])),
    },
    didParseCell: (h) => {
      if (h.section === "body" && h.column.index >= 2 && h.cell.raw === EMPTY) h.cell.styles.textColor = C.gray300;
    },
  });

  addFooters(doc, `Pigment ERP · ${title}`);
  return doc;
}

/** Smaller type and tighter cells for a table with many columns (many
 *  mixers, many cycle ranges), so quantities stay on one line. */
function dense(base: UserOptions): Pick<UserOptions, "styles" | "headStyles"> {
  return {
    styles: { ...base.styles, fontSize: 7.5, cellPadding: { top: 5, bottom: 5, left: 4.5, right: 4.5 } },
    headStyles: { ...base.headStyles, fontSize: 6.5 },
  };
}

/** Builds the PDF and hands it to the browser as a download. */
export function downloadBatchReportPdf(r: BatchReport) {
  buildBatchReportPdf(r).save(batchReportFileName(r));
}
