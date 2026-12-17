// Pigment Details Search as a PDF: the same two panels as the screen
// (components/dashboard/PigmentDetailsSearch), side by side — the Total
// Current Stock card on the left and the latest formula's ingredients on the
// right. A4 portrait.

import { format } from "date-fns";
import type { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { PigmentDetail } from "@/lib/dashboard/queries";
import { formatQty } from "@/lib/formula/calc";
import {
  addFooters,
  C,
  contentWidth,
  createReport,
  fileSafe,
  headRow,
  MARGIN,
  pdfText,
  setFont,
  tableBase,
} from "@/lib/pdf/document";

const kg = (v: number) => `${formatQty(v)} kg`;

/** Width of the stock card, and the gap before the formula panel. */
const CARD_W = 180;
const GAP = 16;

export function pigmentDetailTitle(d: PigmentDetail): string {
  return `Pigment Details — ${d.name}`;
}

export function pigmentDetailFileName(d: PigmentDetail): string {
  return `pigment-details_${fileSafe(d.name)}_${format(new Date(), "yyyy-MM-dd")}.pdf`;
}

export function buildPigmentDetailPdf(d: PigmentDetail): jsPDF {
  const title = pigmentDetailTitle(d);
  const { doc, y: top } = createReport({ orientation: "portrait", title });

  const cardBottom = stockCard(doc, d, top);
  formulaPanel(doc, d, top, cardBottom - top);

  addFooters(doc, `Pigment ERP · ${title}`);
  return doc;
}

/** Builds the PDF and hands it to the browser as a download. */
export function downloadPigmentDetailPdf(d: PigmentDetail) {
  buildPigmentDetailPdf(d).save(pigmentDetailFileName(d));
}

/** The "Total Current Stock" card. Returns its bottom y. */
function stockCard(doc: jsPDF, d: PigmentDetail, top: number): number {
  const pad = 14;
  const inner = CARD_W - 2 * pad;
  const x = MARGIN;
  const short = (d.stock?.remainingKg ?? 0) < 0;

  // Lay the card out first, so the box can be drawn behind its text.
  setFont(doc, 9.5, "bold", C.gray800);
  const nameLines: string[] = doc.splitTextToSize(pdfText(d.name), inner);
  const labelY = top + pad + 6;
  const nameY = labelY + 13;
  const afterName = nameY + (nameLines.length - 1) * 11.5;
  const rows = d.stock
    ? [
        { label: "Total stock", value: kg(d.stock.totalKg), bold: true },
        { label: "of which from formulas", value: kg(d.stock.formulaKg), bold: false },
        { label: "Used in production", value: `− ${kg(d.stock.productionConsumedKg)}`, bold: false },
        ...(d.stock.manualConsumedKg > 0
          ? [{ label: "Manual consumption", value: `− ${kg(d.stock.manualConsumedKg)}`, bold: false }]
          : []),
        { label: "Total consumed", value: `− ${kg(d.stock.consumedKg)}`, bold: true },
      ]
    : [];
  const bigY = afterName + 30;
  const ruleY = bigY + 13;
  const rowY = (i: number) => ruleY + 14 + i * 14;
  const bottom = d.stock ? rowY(rows.length - 1) + pad - 2 : afterName + 18 + pad;

  doc.setLineWidth(0.75);
  doc.setFillColor(...(short ? C.red50 : C.brand50));
  doc.setDrawColor(...(short ? C.red200 : C.brand200));
  doc.roundedRect(x, top, CARD_W, bottom - top, 5, 5, "FD");

  setFont(doc, 7, "bold", C.gray600);
  doc.text("TOTAL CURRENT STOCK", x + pad, labelY);
  setFont(doc, 9.5, "bold", C.gray800);
  doc.text(nameLines, x + pad, nameY, { lineHeightFactor: 11.5 / 9.5 });

  if (!d.stock) {
    setFont(doc, 9, "normal", C.gray600);
    doc.text("Not on the stock list yet.", x + pad, afterName + 18);
    return bottom;
  }

  // The remaining stock, large, with its unit.
  setFont(doc, 24, "bold", short ? C.red700 : C.pacificDark);
  const big = pdfText(formatQty(d.stock.remainingKg));
  doc.text(big, x + pad, bigY);
  const bigW = doc.getTextWidth(big);
  setFont(doc, 12, "bold", C.gray500);
  doc.text("kg", x + pad + bigW + 4, bigY);

  doc.setDrawColor(...(short ? C.red200 : C.brand200));
  doc.setLineWidth(0.5);
  doc.line(x + pad, ruleY, x + CARD_W - pad, ruleY);
  rows.forEach((r, i) => {
    setFont(doc, 8, "normal", C.gray600);
    doc.text(r.label, x + pad, rowY(i));
    setFont(doc, 8, r.bold ? "bold" : "normal", C.gray900);
    doc.text(pdfText(r.value), x + CARD_W - pad, rowY(i), { align: "right" });
  });
  return bottom;
}

/** The latest formula (heading, details line, ingredients table), or the
 *  "no formula" note, beside the stock card. */
function formulaPanel(doc: jsPDF, d: PigmentDetail, top: number, cardHeight: number) {
  const x = MARGIN + CARD_W + GAP;
  const width = contentWidth(doc) - CARD_W - GAP;

  if (!d.formula) {
    const height = Math.max(cardHeight, 90);
    doc.setDrawColor(...C.gray300);
    doc.setLineWidth(0.75);
    doc.setLineDashPattern([3, 2], 0);
    doc.roundedRect(x, top, width, height, 5, 5, "S");
    doc.setLineDashPattern([], 0);
    setFont(doc, 9, "normal", C.gray500);
    const note: string[] = doc.splitTextToSize(pdfText(`No formula has been created under the name “${d.name}”.`), width - 40);
    const lh = 12;
    doc.text(note, x + width / 2, top + height / 2 - ((note.length - 1) * lh) / 2 + 3, { align: "center", lineHeightFactor: lh / 9 });
    return;
  }

  const f = d.formula;
  setFont(doc, 10, "bold", C.gray800);
  const heading: string[] = doc.splitTextToSize(pdfText(`Latest formula: ${d.name}`), width);
  doc.text(heading, x, top + 9, { lineHeightFactor: 1.25 });
  let y = top + 9 + (heading.length - 1) * 12.5;

  const meta = [
    `S.No. ${f.serialNo}`,
    `produced ${kg(f.producedKg)}`,
    ...(f.timesCreated > 1 ? [`latest of ${f.timesCreated} times created`] : []),
  ].join(" · ");
  setFont(doc, 8, "normal", C.gray500);
  const metaLines: string[] = doc.splitTextToSize(pdfText(meta), width);
  doc.text(metaLines, x, y + 13, { lineHeightFactor: 1.35 });
  y += 13 + (metaLines.length - 1) * 10.8 + 9;

  const base = tableBase();
  autoTable(doc, {
    ...base,
    startY: y,
    margin: { ...(base.margin as object), left: x },
    head: [headRow(["S.No.", "Pigment/Color Used", "Quantity"])],
    body: f.items.map((it) => [String(it.lineNo), it.name, `${formatQty(it.quantity)} ${it.unit === "GM" ? "gm" : "kg"}`].map(pdfText)),
    columnStyles: {
      0: { cellWidth: 42, textColor: C.gray600 },
      1: { fontStyle: "bold" },
      2: { halign: "right", fontStyle: "bold" },
    },
    didParseCell: (h) => {
      if (h.section === "head" && h.column.index === 2) h.cell.styles.halign = "right";
    },
  });
}
