"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Inbox, Loader2, SearchX, X } from "lucide-react";
import { deleteFormula } from "@/app/formula-creation/actions";
import { RecordDetailModal } from "@/components/search/RecordDetail";
import { EditDeleteButtons, ReviewButton } from "@/components/ui/RowActions";
import { SuggestCombobox } from "@/components/ui/SuggestCombobox";
import { formatQty } from "@/lib/formula/calc";
import { FORMULA_CREATION_PATH, formulaCreationHref, formulaCreationQuery } from "@/lib/formula/entries-url";
import type { FormulaEntriesPage } from "@/lib/formula/queries";
import type { DetailRef } from "@/lib/search/types";
import type { Suggestion } from "@/lib/suggestions";
import { cn } from "@/lib/utils";

/**
 * Formula Entries: every saved formula, newest first, 25 per page, with a
 * Formula Name filter (pick a name to see only its entries) and Review
 * (read-only overview), Edit and Delete on each row. The page and the filter
 * live in the URL (?page=, ?formula=), so they work together and survive Edit,
 * Delete and a refresh.
 */
export function FormulaEntries({
  data,
  formulaNames,
  editingId,
}: {
  data: FormulaEntriesPage;
  /** Every saved formula name, once each. */
  formulaNames: Suggestion[];
  editingId?: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<DetailRef | null>(null);
  const close = useCallback(() => setTarget(null), []);
  const sectionRef = useRef<HTMLElement>(null);

  // The text in the Formula Name field; the table changes only when a name is
  // picked from the list (or the field is cleared).
  const [query, setQuery] = useState(data.formula);
  const requested = useRef(data.formula);
  useEffect(() => {
    requested.current = data.formula;
    setQuery(data.formula);
  }, [data.formula]);

  const go = (view: { page?: number; formula?: string }) => {
    requested.current = view.formula ?? "";
    startTransition(() => {
      router.push(formulaCreationHref({ edit: params.get("edit") ?? undefined, ...view }), { scroll: false });
    });
  };
  const pick = (s: Suggestion) => go({ formula: s.name });
  const clear = () => {
    setQuery("");
    if (data.formula) go({});
  };

  // Another page is read from its top row: bring the table's start into view
  // (the Pager sits under 25 rows).
  const turnTo = (page: number) => {
    const el = sectionRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
    go({ page, formula: data.formula || undefined });
  };

  const first = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const last = Math.min(data.page * data.pageSize, data.total);
  const keep = formulaCreationQuery({ page: data.page, formula: data.formula });
  const shown = span(first, last);

  return (
    <section ref={sectionRef} className="card mt-8 scroll-mt-20 p-5 lg:scroll-mt-4" aria-labelledby="formula-entries-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="w-full sm:w-80">
          <h2 id="formula-entries-title" className="section-title mb-3">Formula Entries</h2>
          <label htmlFor="formula-filter" className="field-label">Formula Name</label>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <SuggestCombobox
                id="formula-filter"
                value={query}
                onChange={(v) => {
                  setQuery(v);
                  if (v.trim() === "" && data.formula) go({});
                }}
                onSelect={pick}
                onBlur={() => setQuery(requested.current)}
                suggestions={formulaNames}
                placeholder={formulaNames.length ? "Type to search, e.g. A" : "No formulas yet"}
                noMatchLabel={`No formula name matches “${query.trim()}”`}
              />
            </div>
            {(data.formula || query) && (
              <button type="button" onClick={clear} className="btn-secondary shrink-0 px-2.5" aria-label="Clear the Formula Name filter" title="Show all formulas">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        <p className="flex items-center gap-2 text-sm text-slate-600" aria-live="polite">
          {pending && <Loader2 className="h-4 w-4 animate-spin text-brand-500" aria-label="Loading" />}
          {data.total === 0 ? null : data.formula ? (
            <span>
              {data.total} {data.total === 1 ? "entry" : "entries"} for <span className="font-semibold text-slate-900">{data.formula}</span>
              {data.pageCount > 1 && <> · showing {shown}</>}
            </span>
          ) : (
            <span>
              Showing <span className="font-semibold text-slate-900">{shown}</span> of {data.total} {data.total === 1 ? "formula" : "formulas"}
            </span>
          )}
        </p>
      </div>

      <div className={cn("transition-opacity", pending && "pointer-events-none opacity-60")} aria-busy={pending || undefined}>
        {data.total === 0 ? (
          data.formula ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center">
              <SearchX className="h-8 w-8 text-slate-300" aria-hidden />
              <p className="text-sm text-slate-500">
                No formula entries named <span className="font-semibold text-slate-700">{data.formula}</span>.
              </p>
              <button type="button" onClick={clear} className="btn-secondary px-3 py-1.5 text-xs">Show all formulas</button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center">
              <Inbox className="h-8 w-8 text-slate-300" aria-hidden />
              <p className="text-sm text-slate-500">No formulas yet. Saved formulas appear here.</p>
            </div>
          )
        ) : (
          <EntriesTable data={data} editingId={editingId} keep={keep} onReview={(id) => setTarget({ type: "formula", id })} />
        )}

        {data.pageCount > 1 && <Pager data={data} onPage={turnTo} />}
      </div>
      <RecordDetailModal target={target} onClose={close} />
    </section>
  );
}

function EntriesTable({
  data,
  editingId,
  keep,
  onReview,
}: {
  data: FormulaEntriesPage;
  editingId?: string;
  keep: string;
  onReview: (id: string) => void;
}) {
  const th = "whitespace-nowrap px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500";
  const kg = (v: number) => `${formatQty(v)} kg`;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[1000px] text-sm">
        <thead className="border-b border-slate-200 bg-slate-50/80">
          <tr>
            <th className={th}>S.No.</th>
            <th className={th}>Formula Name</th>
            <th className={th}>Formula Type</th>
            <th className={th}>Materials / Colors Used</th>
            <th className={th}>Mixing Time</th>
            <th className={`${th} text-right`}>Total Used</th>
            <th className={`${th} text-right`}>Required</th>
            <th className={`${th} text-right`}>Rate</th>
            <th className={th}>Review</th>
            <th className={`${th} sticky-action text-right`}>Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.rows.map((f) => (
            <tr key={f.id} className={`align-top ${f.id === editingId ? "bg-amber-50" : "bg-white hover:bg-slate-50"}`}>
              <td className="px-3 py-2.5 tabular-nums">{f.serialNo}</td>
              <td className="px-3 py-2.5 font-semibold text-brand-800">{f.name}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{f.typeLabel}</td>
              <td className="px-3 py-2.5 text-slate-700">{f.ingredients}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{f.mixing}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{kg(f.totalUsedKg)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{kg(f.requiredKg)}</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{formatQty(f.rate)}</td>
              <td className="px-2 py-1.5">
                <ReviewButton onClick={() => onReview(f.id)} label={`formula ${f.name}`} />
              </td>
              <td className="sticky-action px-2 py-1.5">
                <EditDeleteButtons
                  id={f.id}
                  label={`Formula ${f.name} (S.No. ${f.serialNo})`}
                  basePath={FORMULA_CREATION_PATH}
                  query={keep}
                  remove={deleteFormula}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "26–50", or "51" for a page holding one entry. */
function span(first: number, last: number): string {
  return first === last ? String(first) : `${first}–${last}`;
}

/** Pages 1, current ± 1 and last; "…" for the rest. */
function pageItems(page: number, count: number): (number | "gap")[] {
  const wanted = [...new Set([1, page - 1, page, page + 1, count])].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  const items: (number | "gap")[] = [];
  wanted.forEach((p, i) => {
    if (i > 0 && p - wanted[i - 1]! > 1) items.push("gap");
    items.push(p);
  });
  return items;
}

/** Page buttons labelled by the entries they hold: 1–25, 26–50, 51–75 … */
function Pager({ data, onPage }: { data: FormulaEntriesPage; onPage: (page: number) => void }) {
  const range = (p: number) => span((p - 1) * data.pageSize + 1, Math.min(p * data.pageSize, data.total));
  const step = "inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label="Formula entries pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-slate-500">
        Page {data.page} of {data.pageCount} · {data.pageSize} entries per page
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={step} disabled={data.page === 1} onClick={() => onPage(data.page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" /> <span className="hidden sm:inline">Prev</span>
        </button>
        {pageItems(data.page, data.pageCount).map((p, i) =>
          p === "gap" ? (
            <span key={`gap-${i}`} className="hidden px-1 text-sm text-slate-400 sm:inline" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p)}
              aria-current={p === data.page ? "page" : undefined}
              aria-label={`Entries ${range(p)}`}
              className={cn(
                "h-9 rounded-lg border px-3 text-sm tabular-nums",
                p === data.page
                  ? "inline-flex items-center border-brand-600 bg-brand-600 font-semibold text-white"
                  : "hidden items-center border-slate-200 bg-white text-slate-700 hover:bg-slate-50 sm:inline-flex",
              )}
            >
              {range(p)}
            </button>
          ),
        )}
        <button type="button" className={step} disabled={data.page === data.pageCount} onClick={() => onPage(data.page + 1)} aria-label="Next page">
          <span className="hidden sm:inline">Next</span> <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}
