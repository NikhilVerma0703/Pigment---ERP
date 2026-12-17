"use client";

import { useEffect } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ArrowLeft, FileSpreadsheet, Printer } from "lucide-react";
import { DownloadPdfButton } from "@/components/ui/DownloadPdfButton";
import { kgText, type BatchReport } from "@/lib/reports/batch";
import { cn } from "@/lib/utils";

const th = "border border-gray-200 bg-gray-50 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600";
const td = "border border-gray-200 px-3 py-2 align-top";

/**
 * The Batch Details Report: basic information, the vertical Materials
 * Consumption table and the horizontal, cycle-wise Pigment Details table,
 * with Excel and PDF exports. Used on the Dashboard and in Searching.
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
  const day = format(parseISO(r.date), "dd MMM yyyy");

  // The PDF mirrors this view (lib/pdf/batch-report); loaded only when asked for.
  const downloadPdf = async () => {
    const { downloadBatchReportPdf } = await import("@/lib/pdf/batch-report");
    downloadBatchReportPdf(r);
  };

  return (
    <div className="space-y-5" id="batch-report">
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

      {/* 1. Basic batch information */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gray-200 bg-gray-200 sm:grid-cols-3 lg:grid-cols-5">
        {(
          [
            ["Batch Number", r.batchNumber],
            ["Date", day],
            ["LOC Number", r.locNumber],
            ["Production / Design Name", r.designName],
            ["Total Number of Cycles Running", r.totalCycles],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="bg-white px-4 py-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{k}</dt>
            <dd className={cn("mt-0.5 font-semibold text-gray-900", k === "Batch Number" && "text-brand-800")}>{v}</dd>
          </div>
        ))}
      </dl>

      {/* Slab Number Details */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-800">Slab Number Details</h3>
        {r.slabs ? (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gray-200 bg-gray-200 lg:grid-cols-4">
            {(
              [
                ["Start Slab Number", String(r.slabs.start), null],
                ["Stop Slab Number", String(r.slabs.stop), null],
                ["Number of Slabs Not Printed", String(r.slabs.notPrinted), null],
                ["Total Number of Slabs", String(r.slabs.total), `${r.slabs.printed} printed + ${r.slabs.notPrinted} not printed`],
              ] as const
            ).map(([k, v, hint]) => (
              <div key={k} className="bg-white px-4 py-3">
                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{k}</dt>
                <dd className={cn("mt-0.5 font-semibold tabular-nums text-gray-900", hint && "text-brand-800")}>
                  {v}
                  {hint && <span className="ml-2 text-xs font-normal text-gray-500">({hint})</span>}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="rounded-lg border border-dashed border-gray-200 px-4 py-3 text-sm text-gray-500">
            Not entered — this record was saved before slab details were added.
          </p>
        )}
      </section>

      {/* 2. Materials consumption — vertical */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-800">Materials Consumption Details</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr>
                <th className={`${th} w-14`}>S.No.</th>
                <th className={th}>Material Name</th>
                <th className={th}>Material Size</th>
                {r.mixers.map((m) => (
                  <th key={m} className={`${th} text-right`}>{m}</th>
                ))}
                <th className={`${th} bg-brand-50 text-right text-brand-800`}>Total Quantity</th>
              </tr>
            </thead>
            <tbody>
              {r.materialRows.map((m) => (
                <tr key={m.key} className={m.sno !== null ? "border-t-2 border-gray-200" : ""}>
                  <td className={`${td} text-gray-600`}>{m.sno ?? ""}</td>
                  <td className={`${td} font-medium text-gray-900`}>{m.material}</td>
                  <td className={`${td} text-gray-700`}>{m.size}</td>
                  {m.perMixer.map((v, i) => (
                    <td key={i} className={`${td} text-right tabular-nums ${v === null ? "text-gray-300" : ""}`}>{kgText(v)}</td>
                  ))}
                  <td className={`${td} bg-brand-50/40 text-right font-semibold tabular-nums ${m.totalKg === null ? "text-gray-300" : ""}`}>
                    {kgText(m.totalKg)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Pigment details — horizontal, cycle-wise */}
      <section>
        <h3 className="mb-2 text-sm font-semibold text-gray-800">Pigment Details</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr>
                <th className={`${th} w-36`}>Mixer</th>
                <th className={th}>Original Pigment Details</th>
                {r.rangeColumns.map((c) => (
                  <th key={c} className={th}>Cycles {c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.pigmentRows.map((p) => (
                <tr key={p.mixer}>
                  <td className={`${td} font-semibold text-gray-900`}>{p.mixer}</td>
                  <td className={`${td} text-gray-800`}>{p.original}</td>
                  {p.ranges.map((v, i) => (
                    <td key={i} className={`${td} ${v === "—" ? "text-gray-300" : "text-gray-800"}`}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
