// Shared building blocks for the Dashboard's PDF reports (Batch Details
// Report, Pigment Details Search). Runs in the browser only: the components
// load it with a dynamic import when "Download PDF" is clicked, so jsPDF never
// weighs on the page itself.
//
// The PDFs mirror the screen: the same headings, labels, values (formatted by
// the same formatQty) and the same colours, taken from tailwind.config.ts and
// Tailwind's gray scale.

import { format } from "date-fns";
import { jsPDF } from "jspdf";
import type { UserOptions } from "jspdf-autotable";

export type RGB = [number, number, number];

/** Screen colours as RGB. */
export const C = {
  brand: [15, 76, 92],
  brand800: [10, 53, 64],
  brand200: [176, 209, 217],
  brand50: [238, 245, 247],
  /** brand-50 at 40 % on white: the Total column's cells. */
  brand50Soft: [250, 252, 253],
  pacificDark: [17, 39, 50],
  gray900: [17, 24, 39],
  gray800: [31, 41, 55],
  gray700: [55, 65, 81],
  gray600: [75, 85, 99],
  gray500: [107, 114, 128],
  gray400: [156, 163, 175],
  gray300: [209, 213, 219],
  gray200: [229, 231, 235],
  gray50: [249, 250, 251],
  white: [255, 255, 255],
  red50: [254, 242, 242],
  red200: [254, 202, 202],
  red700: [185, 28, 28],
} satisfies Record<string, RGB>;

/** Page margins in pt. The bottom one leaves room for the footer. */
export const MARGIN = 40;
export const TOP = 40;
export const BOTTOM = 46;

/** The "—" the screen shows for an empty value. */
export const EMPTY = "—";

// ---------------------------------------------------------------------------
// Text
//
// jsPDF's built-in Helvetica covers the Windows-1252 character set only. One
// character outside it (e.g. "−" or "₂") makes jsPDF re-encode the whole line,
// which then prints as spaced-out garbage. Everything written to the PDF goes
// through pdfText, which keeps every Windows-1252 character as it is and
// swaps the rest for the closest one that prints.
// ---------------------------------------------------------------------------

const WIN_1252_EXTRA = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d,
  0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

const EN_DASH = String.fromCodePoint(0x2013);
const EM_DASH = String.fromCodePoint(0x2014);

/** Unprintable code point → what to print instead. */
const SUBSTITUTES = new Map<number, string>([
  [0x2212, EN_DASH], // minus sign: an en dash looks the same
  [0x2010, "-"], // hyphen
  [0x2011, "-"], // non-breaking hyphen
  [0x2012, EN_DASH], // figure dash
  [0x2015, EM_DASH], // horizontal bar
  [0x2264, "<="],
  [0x2265, ">="],
  [0x2260, "!="],
  [0x2190, "<-"],
  [0x2192, "->"],
  [0x20b9, "Rs."], // rupee sign
  [0x2007, " "], // figure space
  [0x2009, " "], // thin space
  [0x200a, " "], // hair space
  [0x202f, " "], // narrow no-break space
  [0x09, " "], // tab
  [0x0d, ""], // carriage return
]);

const printable = (cp: number) =>
  cp === 10 || (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || WIN_1252_EXTRA.has(cp);

export function pdfText(value: unknown): string {
  let out = "";
  for (const ch of String(value ?? "")) {
    const cp = ch.codePointAt(0) ?? 0;
    if (printable(cp)) out += ch;
    else if (SUBSTITUTES.has(cp)) out += SUBSTITUTES.get(cp);
    else {
      // "₂" → "2", "ﬁ" → "fi"; anything still unprintable becomes "?".
      const plain = ch.normalize("NFKD").replace(/\p{M}/gu, "");
      out += plain && [...plain].every((c) => printable(c.codePointAt(0) ?? 0)) ? plain : "?";
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Page helpers
// ---------------------------------------------------------------------------

export function pageSize(doc: jsPDF): { width: number; height: number } {
  return { width: doc.internal.pageSize.getWidth(), height: doc.internal.pageSize.getHeight() };
}

export function contentWidth(doc: jsPDF): number {
  return pageSize(doc).width - 2 * MARGIN;
}

export function setFont(doc: jsPDF, size: number, style: "normal" | "bold", color: RGB) {
  doc.setFont("helvetica", style);
  doc.setFontSize(size);
  doc.setTextColor(...color);
}

/** Where the last table drawn by jspdf-autotable ended. */
export function lastTableY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

/** `y` if `needed` pt still fit on this page, else the top of a new page. */
export function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  if (y + needed <= pageSize(doc).height - BOTTOM) return y;
  doc.addPage();
  return TOP;
}

/**
 * A new A4 report: a brand-coloured strip, the title (with an optional note
 * on the right, as the screen shows "S.No. 5" beside a section title) and a
 * "generated" line. Returns the document and the y where content starts.
 */
export function createReport(opts: { orientation: "portrait" | "landscape"; title: string; aside?: string }): { doc: jsPDF; y: number } {
  const doc = new jsPDF({ orientation: opts.orientation, unit: "pt", format: "a4", compress: true });
  const { width } = pageSize(doc);
  const title = pdfText(opts.title);
  doc.setProperties({ title, subject: "Pigment Department", creator: "Pigment ERP" });

  doc.setFillColor(...C.brand);
  doc.rect(0, 0, width, 4, "F");

  let asideWidth = 0;
  if (opts.aside) {
    setFont(doc, 9, "normal", C.gray500);
    asideWidth = doc.getTextWidth(pdfText(opts.aside)) + 16;
    doc.text(pdfText(opts.aside), width - MARGIN, 40, { align: "right" });
  }
  setFont(doc, 16, "bold", C.pacificDark);
  const titleLines: string[] = doc.splitTextToSize(title, contentWidth(doc) - asideWidth);
  doc.text(titleLines, MARGIN, 40, { lineHeightFactor: 1.2 });
  let y = 40 + (titleLines.length - 1) * 19.2;

  setFont(doc, 8, "normal", C.gray500);
  doc.text(`Pigment ERP · Pigment Department · Generated ${format(new Date(), "dd MMM yyyy, HH:mm")}`, MARGIN, y + 15);
  doc.setDrawColor(...C.gray200);
  doc.setLineWidth(0.75);
  doc.line(MARGIN, y + 24, width - MARGIN, y + 24);
  y += 44;
  return { doc, y };
}

/** A section heading (as the screen's h3); keeps it on the page with some room below. */
export function sectionTitle(doc: jsPDF, text: string, y: number): number {
  y = ensureSpace(doc, y, 70);
  setFont(doc, 10.5, "bold", C.gray800);
  doc.text(pdfText(text), MARGIN, y);
  return y + 7;
}

/**
 * A row of information tiles, as the screen's bordered grid of label/value
 * pairs: an uppercase grey label above a bold value, each tile wrapping its
 * own text. Returns the y just below the row.
 */
export function infoTiles(doc: jsPDF, y: number, tiles: { label: string; value: string; color?: RGB }[]): number {
  const w = contentWidth(doc) / tiles.length;
  const pad = 10;
  const labelLh = 9;
  const valueLh = 12.5;
  const laid = tiles.map((t) => {
    setFont(doc, 7, "bold", C.gray500);
    const label: string[] = doc.splitTextToSize(pdfText(t.label.toUpperCase()), w - 2 * pad);
    setFont(doc, 10, "bold", C.gray900);
    const value: string[] = doc.splitTextToSize(pdfText(t.value), w - 2 * pad);
    return { ...t, label, value, height: 13 + (label.length - 1) * labelLh + 14 + (value.length - 1) * valueLh + 9 };
  });
  const height = Math.max(...laid.map((t) => t.height));
  y = ensureSpace(doc, y, height);

  doc.setDrawColor(...C.gray200);
  doc.setLineWidth(0.75);
  doc.roundedRect(MARGIN, y, contentWidth(doc), height, 3, 3, "S");
  laid.forEach((t, i) => {
    const x = MARGIN + i * w;
    if (i > 0) doc.line(x, y, x, y + height);
    setFont(doc, 7, "bold", C.gray500);
    doc.text(t.label, x + pad, y + 13, { lineHeightFactor: labelLh / 7 });
    setFont(doc, 10, "bold", t.color ?? C.gray900);
    doc.text(t.value, x + pad, y + 13 + (t.label.length - 1) * labelLh + 14, { lineHeightFactor: valueLh / 10 });
  });
  return y + height;
}

/** Table settings shared by every report table: the screen's grey header row,
 *  hairline grid and type sizes. Merge per-table settings on top. */
export function tableBase(): UserOptions {
  return {
    theme: "grid",
    margin: { left: MARGIN, right: MARGIN, top: TOP, bottom: BOTTOM },
    rowPageBreak: "avoid",
    showHead: "everyPage",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      textColor: C.gray900,
      lineColor: C.gray200,
      lineWidth: 0.5,
      cellPadding: { top: 5.5, bottom: 5.5, left: 7, right: 7 },
      valign: "top",
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: C.gray50,
      textColor: C.gray600,
      fontStyle: "bold",
      fontSize: 7,
      lineColor: C.gray200,
      lineWidth: 0.5,
      valign: "middle",
    },
    bodyStyles: { fillColor: C.white },
  };
}

/** Header labels as the screen shows them (uppercase). */
export function headRow(labels: string[]): string[] {
  return labels.map((l) => pdfText(l.toUpperCase()));
}

/** "Page n of N" and the report name at the foot of every page. Call last. */
export function addFooters(doc: jsPDF, label: string) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    const { width, height } = pageSize(doc);
    doc.setDrawColor(...C.gray200);
    doc.setLineWidth(0.5);
    doc.line(MARGIN, height - 30, width - MARGIN, height - 30);
    setFont(doc, 7.5, "normal", C.gray400);
    const page = `Page ${i} of ${pages}`;
    const left: string[] = doc.splitTextToSize(pdfText(label), contentWidth(doc) - doc.getTextWidth(page) - 24);
    doc.text(left[0] ?? "", MARGIN, height - 18);
    doc.text(page, width - MARGIN, height - 18, { align: "right" });
  }
}

/** A safe file name part: letters, digits, dot, dash and underscore only. */
export function fileSafe(value: string): string {
  return value.replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "") || "report";
}
