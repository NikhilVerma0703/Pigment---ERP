import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { formatQty } from "@/lib/formula/calc";
import { cn } from "@/lib/utils";

export function KpiCard({
  icon: Icon,
  label,
  value,
  unit,
  hint,
  compact,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  compact?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={cn("card card-hover relative flex min-w-0 flex-col overflow-hidden", compact ? "p-4" : "p-5")}>
      {/* A thin teal accent along the top edge. */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand-600 via-brand-400 to-brand-200" />
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase leading-snug tracking-[0.06em] text-slate-500">{label}</span>
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-xl bg-brand-600 bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-brand",
            compact ? "h-9 w-9" : "h-10 w-10",
          )}
        >
          <Icon className={compact ? "h-4 w-4" : "h-[18px] w-[18px]"} aria-hidden />
        </span>
      </div>
      <div className={cn("mt-2 font-bold tabular-nums tracking-tight text-pacific-dark", compact ? "text-[26px] leading-8" : "text-[32px] leading-10")}>
        {value}
        {unit && <span className="ml-1 text-sm font-semibold text-slate-500">{unit}</span>}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
      {children && <div className="mt-3 border-t border-slate-100 pt-2.5">{children}</div>}
    </div>
  );
}

/** A short name → quantity list inside a KPI card. */
export function KgList({ items, empty }: { items: { name: string; kg: number }[]; empty: string }) {
  if (items.length === 0) return <p className="text-xs text-slate-400">{empty}</p>;
  return (
    <ul className="max-h-32 space-y-1 overflow-y-auto pr-1 text-xs">
      {items.map((i) => (
        <li key={i.name} className="flex items-center justify-between gap-2">
          <span className="truncate text-slate-700" title={i.name}>{i.name}</span>
          <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatQty(i.kg)} kg</span>
        </li>
      ))}
    </ul>
  );
}

/** A short list of names inside a KPI card. */
export function NameList({ label, names, tone }: { label: string; names: string[]; tone: "new" | "existing" }) {
  if (names.length === 0) return null;
  return (
    <div className="text-xs">
      <span className={cn("font-semibold", tone === "new" ? "text-emerald-700" : "text-slate-600")}>{label}: </span>
      <span className="text-slate-700">{names.join(", ")}</span>
    </div>
  );
}
