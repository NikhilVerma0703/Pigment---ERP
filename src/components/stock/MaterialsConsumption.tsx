import { format, parseISO } from "date-fns";
import { formatQty } from "@/lib/formula/calc";
import type { StockPageData } from "@/lib/stock/queries";

/** Materials (Grit, Powder, Resin, …): consumption only, per day and in total. */
export function MaterialsConsumption({ data }: { data: StockPageData["materials"] }) {
  if (data.rows.length === 0) {
    return (
      <p className="empty-state">
        No material consumption yet. It appears here once a Daily Production record is saved.
      </p>
    );
  }
  const num = "px-3 py-2.5 text-right tabular-nums";
  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
            <tr>
              <th className="sticky left-0 z-10 w-14 bg-slate-50 px-3 py-2 text-left">S.No.</th>
              <th className="sticky left-14 z-10 min-w-[140px] bg-slate-50 px-3 py-2 text-left">Material</th>
              {data.dates.map((d) => (
                <th key={d} className="whitespace-nowrap px-3 py-2 text-right">{format(parseISO(d), "dd MMM")}</th>
              ))}
              <th className="whitespace-nowrap bg-brand-50 px-3 py-2 text-right text-brand-800">Total Consumed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.rows.map((r, i) => (
              <tr key={r.name}>
                <td className="sticky left-0 bg-white px-3 py-2.5 text-slate-600">{i + 1}</td>
                <td className="sticky left-14 bg-white px-3 py-2.5 font-medium text-slate-900">{r.name}</td>
                {data.dates.map((d) => (
                  <td key={d} className={num}>
                    {r.byDate[d] ? formatQty(r.byDate[d]) : <span className="text-slate-300">—</span>}
                  </td>
                ))}
                <td className={`${num} bg-brand-50/50 font-semibold text-slate-900`}>{formatQty(r.totalKg)} kg</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
