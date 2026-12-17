import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConsumptionTrendChart, MostConsumedChart, StockComparisonChart } from "@/components/stock/ConsumptionCharts";
import { MaterialsConsumption } from "@/components/stock/MaterialsConsumption";
import { LowStockAlerts } from "@/components/stock/LowStockAlerts";
import { StockEntryForm } from "@/components/stock/StockEntryForm";
import { StockTable, UntrackedNotice } from "@/components/stock/StockOverview";
import { AnalyticsRangeSelect } from "@/components/stock/AnalyticsRangeSelect";
import { parseAnalyticsRange } from "@/lib/stock/constants";
import { getStockPageData } from "@/lib/stock/queries";

export const metadata: Metadata = { title: "Stocks and Consumption" };

// Stock and consumption are computed from the saved records on every request.
export const dynamic = "force-dynamic";

export default async function StocksConsumptionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const range = parseAnalyticsRange((await searchParams).range);
  const data = await getStockPageData(range);

  return (
    <div className="space-y-6">
      <PageHeader icon={BarChart3} title="Stocks and Consumption" />

      {/* 1. Pigment/Color stock */}
      <section className="card p-5">
        <h2 className="section-title mb-4">Stock</h2>
        <StockEntryForm suggestions={data.pigmentSuggestions} untracked={data.untrackedSuggestions} />

        <h3 className="mb-3 mt-8 text-sm font-semibold text-slate-800">Stock Summary</h3>
        {data.stocks.length === 0 ? (
          <p className="empty-state">
            No pigment stock yet. Add pigments above to start tracking.
          </p>
        ) : (
          <StockTable stocks={data.stocks} kinds={data.pigmentSuggestions} />
        )}
        <UntrackedNotice untracked={data.untracked} />
      </section>

      {/* Low stock alerts — pigments/colors only */}
      <section className="card p-5">
        <h2 className="section-title mb-4">Low Stock Alerts</h2>
        <LowStockAlerts stocks={data.stocks} />
      </section>

      {/* 2. Materials — consumption only */}
      <section className="card p-5">
        <h2 className="section-title mb-4">Materials Used Consumption</h2>
        <MaterialsConsumption data={data.materials} />
      </section>

      {/* 3. Analytics */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Consumption Analytics</h2>
          <AnalyticsRangeSelect value={range} />
        </div>
        <div className="space-y-6">
          <StockComparisonChart stocks={data.stocks} rangeDays={data.rangeDays} />
          <div className="grid gap-6 xl:grid-cols-2 [&>*]:min-w-0">
            <ConsumptionTrendChart trend={data.trend} />
            <MostConsumedChart pigments={data.topPigments} materials={data.topMaterials} rangeDays={data.rangeDays} />
          </div>
        </div>
      </div>
    </div>
  );
}
