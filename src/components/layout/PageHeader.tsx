import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** The title block at the top of every page: the section's icon tile, a
 *  "Pigment Department" eyebrow, the title and an optional line below it. */
export function PageHeader({
  title,
  description,
  actions,
  icon: Icon,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-5">
      <div className="flex min-w-0 items-center gap-4">
        {Icon && (
          <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-600 bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-brand ring-1 ring-inset ring-white/10 sm:flex">
            <Icon className="h-6 w-6" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-500">Pigment Department</p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-pacific-dark md:text-[28px] md:leading-9">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
        </div>
      </div>
      {actions}
    </div>
  );
}
