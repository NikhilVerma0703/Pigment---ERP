import type { Metadata } from "next";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { Download, Factory, Scale } from "lucide-react";
import { BatchSearch } from "@/components/dashboard/BatchSearch";
import { PageHeader } from "@/components/layout/PageHeader";
import { BatchReportView } from "@/components/reports/BatchReportView";
import { DownloadForm } from "@/components/reports/DownloadForm";
import { ConsumptionView, ProductionSummaryView, ReportRangeFilter } from "@/components/reports/ReportViews";
import { monthOptions, parseReportRange, parseReportTab, REPORT_TABS, type ReportTab } from "@/lib/reports/period";
import { getBatchOptions } from "@/lib/dashboard/queries";
import { buildBatchReport } from "@/lib/reports/batch";
import { getConsumptionReport, getProductionSummary } from "@/lib/reports/queries";
import { getProductionDetail } from "@/lib/search/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports and Downloads" };

// Reports are built from the saved records on every request.
export const dynamic = "force-dynamic";

const TAB_ICONS: Record<ReportTab, typeof Factory> = { production: Factory, consumption: Scale, downloads: Download };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const tab = parseReportTab(params);
  const { from, to, group } = parseReportRange(params);
  const label = (d: string) => format(parseISO(d), "dd MMM yyyy");
  const rangeLabel = from === to ? label(from) : `${label(from)} – ${label(to)}`;

  let body: React.ReactNode;
  if (tab === "production") {
    const summary = await getProductionSummary(from, to, group);
    body = (
      <>
        <ReportRangeFilter key={`${from}${to}${group}`} tab={tab} from={from} to={to} group={group} />
        <ProductionSummaryView summary={summary} rangeLabel={rangeLabel} />
      </>
    );
  } else if (tab === "consumption") {
    const report = await getConsumptionReport(from, to);
    body = (
      <>
        <ReportRangeFilter key={`${from}${to}`} tab={tab} from={from} to={to} />
        <ConsumptionView report={report} rangeLabel={rangeLabel} />
      </>
    );
  } else {
    // Downloads: the period reports, then a Batch Number's Batch Details Report
    // (screen, Excel and PDF in the plant's production record format).
    const batchId = typeof params.batch === "string" && params.batch.length <= 64 ? params.batch : undefined;
    const [batchOptions, batchDetail] = await Promise.all([getBatchOptions(), batchId ? getProductionDetail(batchId) : null]);
    const batchReport = batchDetail ? buildBatchReport(batchDetail) : null;
    body = (
      <>
        <DownloadForm months={monthOptions()} />
        <section className="card p-5" aria-labelledby="batch-report-heading">
          <h2 id="batch-report-heading" className="mb-4 text-base font-semibold text-pacific-dark">
            Batch Details Report{batchReport ? ` — ${batchReport.batchNumber}` : ""}
          </h2>
          <BatchSearch options={batchOptions} selectedId={batchReport?.id} />
          {batchReport ? (
            <BatchReportView report={batchReport} scrollIntoView />
          ) : (
            <p className="rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500">
              {batchId ? "That batch no longer exists." : "Search a Batch Number above to see its report and download it as Excel or PDF."}
            </p>
          )}
        </section>
      </>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Reports and Downloads" />

      <nav className="flex flex-wrap gap-2" aria-label="Report sections">
        {REPORT_TABS.map((t, i) => {
          const Icon = TAB_ICONS[t.value];
          const active = t.value === tab;
          return (
            <Link
              key={t.value}
              href={`/reports?tab=${t.value}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition",
                active ? "border-brand bg-brand text-white shadow-sm" : "border-gray-300 bg-white text-gray-700 hover:border-brand-300 hover:bg-brand-50",
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {i + 1}. {t.label}
            </Link>
          );
        })}
      </nav>

      {body}
    </div>
  );
}
