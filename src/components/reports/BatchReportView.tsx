"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, FileSpreadsheet, Printer } from "lucide-react";
import { DownloadPdfButton } from "@/components/ui/DownloadPdfButton";
import type { BatchReport } from "@/lib/reports/batch";
import { buildBatchSheet, cellText, SHEET_COLORS, SHEET_FONT, type SheetCell } from "@/lib/reports/batch-sheet";
import { PACIFIC_LOGO_DATA_URL } from "@/lib/reports/pacific-logo";

/** Excel column width (characters) → pixels, as Excel draws Calibri 11. */
const px = (chars: number) => Math.round(chars * 7 + 5);
/** Points → pixels. */
const ptPx = (pt: number) => Math.round((pt * 4) / 3);

function cellStyle(c: SheetCell): React.CSSProperties {
  return {
    background: c.fill ? `#${SHEET_COLORS[c.fill]}` : "#fff",
    color: `#${c.color ? SHEET_COLORS[c.color] : SHEET_COLORS.ink}`,
    fontWeight: c.bold ? 700 : 400,
    fontStyle: c.italic ? "italic" : "normal",
    fontSize: ptPx(c.size ? SHEET_FONT[c.size] : SHEET_FONT.body),
    textAlign: c.align,
    border: `1px solid #${SHEET_COLORS.border}`,
  };
}

/**
 * The Batch Details Report in the plant's "Quartz Plant – Production / Cycle &
 * Material Consumption Record" format, with Excel and PDF exports. The screen,
 * the workbook and the PDF all draw the same grid (lib/reports/batch-sheet).
 * Used on the Dashboard, in Reports → Downloads and in Searching.
 */
export function BatchReportView({
  report: r,
  backHref,
  showPrint,
  scrollIntoView,
}: {
  report: BatchReport;
  backHref?: string;
  showPrint?: boolean;
  /** Scroll to the report whenever a different batch is shown. */
  scrollIntoView?: boolean;
}) {
  useEffect(() => {
    if (scrollIntoView) document.getElementById("batch-report")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [scrollIntoView, r.id]);

  const sheet = useMemo(() => buildBatchSheet(r), [r]);
  const rows = useMemo(() => {
    const out: SheetCell[][] = Array.from({ length: sheet.rowCount }, () => []);
    for (const c of sheet.cells) out[c.row].push(c);
    return out.map((cells) => cells.sort((a, b) => a.col - b.col));
  }, [sheet]);
  const totalPx = sheet.widths.reduce((a, w) => a + px(w), 0);

  // The PDF draws the same grid (lib/pdf/batch-report); loaded only when asked for.
  const downloadPdf = async () => {
    const { downloadBatchReportPdf } = await import("@/lib/pdf/batch-report");
    downloadBatchReportPdf(r);
  };

  return (
    <div className="space-y-4" id="batch-report">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {backHref && (
          <Link href={backHref} className="btn-secondary">
            <ArrowLeft className="h-4 w-4" /> Back to Search
          </Link>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <a href={`/api/batch-report/${r.id}`} download className="btn-secondary">
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Export Excel
          </a>
          <DownloadPdfButton onDownload={downloadPdf} />
          {showPrint && (
            <button type="button" onClick={() => window.print()} className="btn-secondary">
              <Printer className="h-4 w-4" /> Print
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-2 print:overflow-visible print:border-0 print:p-0">
        <table
          aria-label={`Batch Details Report — ${r.batchNumber}`}
          className="w-full table-fixed border-collapse leading-tight"
          style={{ minWidth: totalPx, fontFamily: "Calibri, Carlito, Arial, sans-serif" }}
        >
          <colgroup>
            {sheet.widths.map((w, i) => (
              <col key={i} style={{ width: `${(px(w) / totalPx) * 100}%` }} />
            ))}
          </colgroup>
          <tbody>
            {rows.map((cells, ri) => (
              <tr key={ri} style={{ height: ptPx(sheet.heights[ri]) }}>
                {cells.map((c) => {
                  const Cell = c.row === 9 ? "th" : "td";
                  return (
                    <Cell
                      key={c.col}
                      rowSpan={c.rowSpan > 1 ? c.rowSpan : undefined}
                      colSpan={c.colSpan > 1 ? c.colSpan : undefined}
                      scope={c.row === 9 ? "col" : undefined}
                      className="break-words px-1 py-0.5 align-middle tabular-nums"
                      style={cellStyle(c)}
                    >
                      {c.logo ? (
                        <img src={PACIFIC_LOGO_DATA_URL} alt="Pacific Surfaces" className="mx-auto block h-auto max-h-[64px] w-auto max-w-full" />
                      ) : (
                        cellText(c)
                      )}
                    </Cell>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
