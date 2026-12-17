"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1" aria-label="Main">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
              active
                ? "bg-brand-600 bg-gradient-to-r from-brand-600 to-brand-500 text-white shadow-brand"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <Icon
              className={cn("h-[18px] w-[18px] shrink-0 transition", active ? "text-white" : "text-slate-400 group-hover:text-brand-600")}
              aria-hidden
            />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The Pacific Surfaces mark on the ERP's dark tile, as on the main ERP. */
function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pacific-dark shadow-md ring-1 ring-black/5">
        <img src="/pacific-mark-white.png" alt="Pacific Surfaces" width={22} height={22} className="h-[22px] w-[22px] object-contain" />
      </div>
      <div className="min-w-0 leading-tight">
        <div className="text-[15px] font-bold tracking-tight text-pacific-dark">Pigment ERP</div>
        <div className="text-xs text-slate-500">Pigment Department</div>
      </div>
    </div>
  );
}

function SectionLabel() {
  return <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Pigment</p>;
}

function Footer() {
  return (
    <div className="border-t border-slate-200/80 px-5 py-4 text-[11px] leading-relaxed text-slate-400">
      Pacific Engineered Surfaces Pvt Ltd
    </div>
  );
}

export function Sidebar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <>
      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white/85 backdrop-blur lg:flex print:hidden">
        <div className="flex h-[72px] shrink-0 items-center border-b border-slate-200/80 px-5">
          <Brand />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
          <SectionLabel />
          <NavLinks />
        </div>
        <Footer />
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-2.5 shadow-sm backdrop-blur lg:hidden print:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-lg border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-100"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5">
              <Brand />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-700 transition hover:bg-slate-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
              <SectionLabel />
              <NavLinks onNavigate={() => setOpen(false)} />
            </div>
            <Footer />
          </div>
        </div>
      )}
    </>
  );
}
