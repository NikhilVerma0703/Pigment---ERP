"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { StockActions } from "@/components/stock/StockAdjust";
import { SuggestCombobox } from "@/components/ui/SuggestCombobox";
import { formatQty } from "@/lib/formula/calc";
import type { NamedKg, StockRow } from "@/lib/stock/queries";
import type { Suggestion } from "@/lib/suggestions";
import { cn, nameKey } from "@/lib/utils";

const kg = (v: number) => `${formatQty(v)} kg`;

function pctRemaining(s: StockRow): number {
  if (s.totalKg <= 0) return 0;
  return Math.max(0, Math.min(100, (s.remainingKg / s.totalKg) * 100));
}

/** Stock summary, one row per pigment/colour/formula on the stock list.
 *  Total Stock = Initial + Manual Additions + From Formulas;
 *  Total Consumed = Used in Production (automatic) + Manual Consumption;
 *  Remaining = Total Stock − Total Consumed.
 *  The Pigment/Color search above it narrows the rows (any part of the name;
 *  a name picked from its list shows just that row); each row keeps its S.No.,
 *  Adjust and History. */
export function StockTable({ stocks: all, kinds = [] }: { stocks: StockRow[]; kinds?: Suggestion[] }) {
  const [query, setQuery] = useState("");
  const searchList = useMemo<Suggestion[]>(() => {
    const kindByKey = new Map(kinds.map((k) => [nameKey(k.name), k.kind]));
    return all.map((s) => ({ kind: kindByKey.get(nameKey(s.name)) ?? "color", id: s.id, name: s.name }));
  }, [all, kinds]);
  const key = nameKey(query);
  const rows = useMemo(() => {
    const numbered = all.map((s, i) => ({ s, no: i + 1 }));
    if (!key) return numbered;
    const exact = numbered.filter(({ s }) => nameKey(s.name) === key);
    return exact.length ? exact : numbered.filter(({ s }) => nameKey(s.name).includes(key));
  }, [all, key]);
  const stocks = rows.map((r) => r.s);
  const sum = (f: (s: StockRow) => number) => stocks.reduce((t, s) => t + f(s), 0);
  const num = "px-3 py-2.5 text-right tabular-nums";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm">
          <label htmlFor="stock-search" className="field-label">Pigment/Color</label>
          <SuggestCombobox
              id="stock-search"
              value={query}
              onChange={setQuery}
              suggestions={searchList}
              maxShown={Infinity}
              noMatchLabel="No pigment/color on the stock list matches."
              placeholder="Search pigment, color or formula"
              aria-label="Search the Stock Summary by pigment/color"
            />
        </div>
        {key && (
          <button type="button" className="btn-secondary" onClick={() => setQuery("")}>
            <X className="h-4 w-4" /> Clear
          </button>
        )}
        <p className="ml-auto text-sm text-slate-500" aria-live="polite">
          {key ? `Showing ${rows.length} of ${all.length} pigments` : `${all.length} pigments`}
        </p>
      </div>
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[1280px] text-sm">
        <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          <tr>
            <th className="w-14 px-3 py-2 text-left">S.No.</th>
            <th className="px-3 py-2 text-left">Pigment/Color</th>
            <th className="px-3 py-2 text-right">Initial Stock</th>
            <th className="px-3 py-2 text-right">Manual Additions</th>
            <th className="px-3 py-2 text-right">From Formulas</th>
            <th className="px-3 py-2 text-right">Total Stock</th>
            <th className="px-3 py-2 text-right">Used in Production</th>
            <th className="px-3 py-2 text-right">Manual Consumption</th>
            <th className="px-3 py-2 text-right">Total Consumed</th>
            <th className="px-3 py-2 text-right">Remaining</th>
            <th className="w-32 px-3 py-2 text-left">Remaining %</th>
            <th className="px-3 py-2 text-right"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 && (
            <tr>
              <td colSpan={13} className="px-3 py-8 text-center text-slate-500">
                No pigment/color on the stock list matches &ldquo;{query.trim()}&rdquo;.
              </td>
            </tr>
          )}
          {rows.map(({ s, no }) => {
            const short = s.remainingKg < 0;
            return (
              <tr key={s.id}>
                <td className="px-3 py-2.5 text-slate-600">{no}</td>
                <td className="px-3 py-2.5">
                  <span className="font-medium text-slate-900">{s.name}</span>
                </td>
                <td className={cn(num, "text-slate-600")}>{kg(s.initialKg)}</td>
                <td className={cn(num, "text-slate-600")}>{kg(s.manualKg)}</td>
                <td className={cn(num, "text-slate-600")}>{kg(s.formulaKg)}</td>
                <td className={cn(num, "font-medium")}>{kg(s.totalKg)}</td>
                <td className={cn(num, "text-slate-600")}>{kg(s.productionConsumedKg)}</td>
                <td className={cn(num, "text-slate-600")}>{kg(s.manualConsumedKg)}</td>
                <td className={cn(num, "font-medium")}>{kg(s.consumedKg)}</td>
                <td className={cn(num, "font-semibold", short ? "text-red-600" : "text-slate-900")}>
                  {short && <AlertTriangle className="mr-1 inline h-3.5 w-3.5 -translate-y-px" aria-label="Short" />}
                  {kg(s.remainingKg)}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn("h-full rounded-full", short ? "bg-red-500" : "bg-brand-500")}
                        style={{ width: `${short ? 100 : pctRemaining(s)}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-xs tabular-nums text-slate-600">
                      {short ? "0%" : `${Math.round(pctRemaining(s))}%`}
                    </span>
                  </div>
                </td>
                <td className="px-2 py-1.5">
                  <StockActions pigmentId={s.id} name={s.name} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
          <tr>
            <td className="px-3 py-2.5" colSpan={2}>Total ({key ? `${stocks.length} of ${all.length}` : stocks.length} pigments)</td>
            <td className={num}>{kg(sum((s) => s.initialKg))}</td>
            <td className={num}>{kg(sum((s) => s.manualKg))}</td>
            <td className={num}>{kg(sum((s) => s.formulaKg))}</td>
            <td className={num}>{kg(sum((s) => s.totalKg))}</td>
            <td className={num}>{kg(sum((s) => s.productionConsumedKg))}</td>
            <td className={num}>{kg(sum((s) => s.manualConsumedKg))}</td>
            <td className={num}>{kg(sum((s) => s.consumedKg))}</td>
            <td className={num}>{kg(sum((s) => s.remainingKg))}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </div>
    </div>
  );
}

export function UntrackedNotice({ untracked }: { untracked: NamedKg[] }) {
  if (untracked.length === 0) return null;
  return (
    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="h-4 w-4" aria-hidden /> Used in Daily Production but not on the stock list
      </div>
      <p className="mt-1 text-amber-800">
        Add these with &quot;+ Add&quot; above to track their stock:{" "}
        {untracked.map((u, i) => (
          <span key={u.name}>
            {i > 0 && ", "}
            <span className="font-medium">{u.name}</span> ({kg(u.kg)})
          </span>
        ))}
      </p>
    </div>
  );
}
