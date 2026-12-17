"use client";

import { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Droplet, FlaskConical, History, Palette, Plus, type LucideIcon } from "lucide-react";
import type { Suggestion, SuggestionKind } from "@/lib/suggestions";
import { cn, nameKey } from "@/lib/utils";

const MAX_SHOWN = 50;

/** Above page content, sticky headers and the z-50 dialogs. */
const LIST_Z = 60;

type ListRect = { left: number; width: number; top?: number; bottom?: number; maxHeight: number };

const sameRect = (a: ListRect | null, b: ListRect | null) =>
  a === b ||
  (!!a && !!b && a.left === b.left && a.width === b.width && a.top === b.top && a.bottom === b.bottom && a.maxHeight === b.maxHeight);

/** The part of the screen the user can see: the visual viewport (smaller than
 *  the window while a phone's keyboard is open or the page is zoomed), in the
 *  same layout-viewport coordinates as getBoundingClientRect and position: fixed. */
function visibleViewport() {
  const vv = window.visualViewport;
  const docW = document.documentElement.clientWidth || window.innerWidth;
  const docH = document.documentElement.clientHeight || window.innerHeight;
  if (!vv) return { top: 0, left: 0, right: docW, bottom: docH, layoutH: docH };
  return {
    top: vv.offsetTop,
    left: vv.offsetLeft,
    right: Math.min(vv.offsetLeft + vv.width, docW),
    bottom: Math.min(vv.offsetTop + vv.height, docH),
    layoutH: docH,
  };
}

/** Whether any of the input can still be seen: not scrolled out of a table's
 *  (or any other) scroll box, nor off screen. */
function inputVisible(el: HTMLElement, r: DOMRect, view: ReturnType<typeof visibleViewport>) {
  let { top, left, right, bottom } = view;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    const clipsX = cs.overflowX !== "visible";
    const clipsY = cs.overflowY !== "visible";
    if (!clipsX && !clipsY) continue;
    const pr = p.getBoundingClientRect();
    if (clipsX) {
      left = Math.max(left, pr.left);
      right = Math.min(right, pr.right);
    }
    if (clipsY) {
      top = Math.max(top, pr.top);
      bottom = Math.min(bottom, pr.bottom);
    }
  }
  return r.bottom > top && r.top < bottom && r.right > left && r.left < right;
}

const KINDS: Record<SuggestionKind, { label: string; icon: LucideIcon; icon_cls: string; badge_cls: string; order: number }> = {
  formula: { label: "Formula", icon: FlaskConical, icon_cls: "text-brand-500", badge_cls: "bg-brand-100 text-brand-700", order: 0 },
  color: { label: "Color", icon: Palette, icon_cls: "text-amber-500", badge_cls: "bg-amber-50 text-amber-700", order: 1 },
  material: { label: "Material", icon: Droplet, icon_cls: "text-slate-400", badge_cls: "bg-slate-100 text-slate-600", order: 2 },
  value: { label: "", icon: History, icon_cls: "text-slate-400", badge_cls: "", order: 3 },
};

interface Props {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  suggestions: Suggestion[];
  invalid?: boolean;
  placeholder?: string;
  id?: string;
  "aria-label"?: string;
  /** Names that must not be offered (e.g. the formula being created). */
  excludeKeys?: string[];
  /** Shown under the list when the typed text matches nothing, e.g. "New material". */
  newLabel?: string;
  /** Called when a suggestion is picked (click or Enter), after onChange. */
  onSelect?: (suggestion: Suggestion) => void;
  /** For a field that only accepts listed names (a filter): shown instead of
   *  the "new value" row, and only when nothing matches. */
  noMatchLabel?: string;
  /** How many matches the list shows (default 50); Infinity shows them all. */
  maxShown?: number;
}

/**
 * Free-text input with suggestions. Picking a suggestion fills the field;
 * typing a name that is not in the list is allowed and saved as a new value.
 * Saved formulas sort first, then colours, then materials, then plain values.
 *
 * The list is rendered into document.body (a portal) and positioned with
 * inline position: fixed at the input's screen position. So nothing around
 * the field can move, clip or cover it: not a table's scroll box, a mixer
 * section, a dialog, a transformed or filtered ancestor, nor a global or
 * scoped stylesheet rule (e.g. one giving every .overflow-auto element
 * position: relative, which would drop the list into the page and leave it
 * far below and to the right of the field). It follows the field while the
 * page or any container scrolls or resizes, opens upwards when there is
 * little room below, stays inside the visible screen, and hides while the
 * field is scrolled out of view.
 */
export const SuggestCombobox = forwardRef<HTMLInputElement, Props>(function SuggestCombobox(
  {
    value,
    onChange,
    onBlur,
    suggestions,
    invalid,
    placeholder,
    id,
    excludeKeys = [],
    newLabel = "New value",
    onSelect,
    noMatchLabel,
    maxShown = MAX_SHOWN,
    "aria-label": ariaLabel,
  },
  forwardedRef,
) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [rect, setRectState] = useState<ListRect | null>(null);
  const setRect = useCallback((next: ListRect | null) => setRectState((cur) => (sameRect(cur, next) ? cur : next)), []);

  const setRefs = (el: HTMLInputElement | null) => {
    inputRef.current = el;
    if (typeof forwardedRef === "function") forwardedRef(el);
    else if (forwardedRef) forwardedRef.current = el;
  };

  const key = nameKey(value ?? "");
  const matches = useMemo(() => {
    const excluded = new Set(excludeKeys);
    return suggestions
      .filter((s) => !excluded.has(nameKey(s.name)))
      .filter((s) => key === "" || nameKey(s.name).includes(key))
      .sort((a, b) => {
        // Prefix matches above substring matches, then by kind, then A–Z.
        const ap = nameKey(a.name).startsWith(key) ? 0 : 1;
        const bp = nameKey(b.name).startsWith(key) ? 0 : 1;
        if (ap !== bp) return ap - bp;
        if (a.kind !== b.kind) return KINDS[a.kind].order - KINDS[b.kind].order;
        return a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true });
      })
      .slice(0, maxShown);
  }, [suggestions, key, excludeKeys, maxShown]);

  const exact = suggestions.find((s) => nameKey(s.name) === key);

  const place = useCallback(() => {
    const el = inputRef.current;
    if (!el || !el.isConnected) return setRect(null);
    const r = el.getBoundingClientRect();
    const view = visibleViewport();
    if (!inputVisible(el, r, view)) return setRect(null);
    // Stay on screen: never wider than the visible screen, shifted left when
    // the field is near the right edge, and opened upwards when there is
    // little room below (e.g. a field near the bottom of a phone screen).
    const width = Math.min(Math.max(r.width, 260), view.right - view.left - 16);
    const left = Math.max(view.left + 8, Math.min(r.left, view.right - width - 8));
    const below = view.bottom - r.bottom - 12;
    const above = r.top - view.top - 12;
    setRect(
      below < 200 && above > below
        ? { left, width, bottom: view.layoutH - r.top + 4, maxHeight: Math.min(288, above) }
        : { left, width, top: r.bottom + 4, maxHeight: Math.min(288, Math.max(below, 120)) },
    );
  }, [setRect]);

  // Placed before paint when opened, and again after every render while open
  // (rows added or errors shown above the field move it).
  useLayoutEffect(() => {
    if (open) place();
  });

  useEffect(() => {
    if (!open) return;
    // Follow the field: page or container scroll, window or phone-keyboard
    // resize, and layout changes elsewhere on the page. (Browsers already send
    // these at most once a frame, and place() only re-renders on a change.)
    const schedule = () => place();
    const vv = window.visualViewport;
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    vv?.addEventListener("resize", schedule);
    vv?.addEventListener("scroll", schedule);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    ro?.observe(document.body);
    if (inputRef.current) ro?.observe(inputRef.current);
    return () => {
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      vv?.removeEventListener("resize", schedule);
      vv?.removeEventListener("scroll", schedule);
      ro?.disconnect();
    };
  }, [open, place]);

  useEffect(() => setActive(0), [key]);

  const choose = (s: Suggestion) => {
    onChange(s.name);
    setOpen(false);
    onSelect?.(s);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, Math.max(matches.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      // Enter picks the highlighted suggestion instead of submitting the form.
      if (open && matches[active]) {
        e.preventDefault();
        choose(matches[active]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showList = open && (matches.length > 0 || key !== "");
  const ExactIcon = exact && exact.kind !== "value" ? KINDS[exact.kind].icon : null;

  return (
    <div className="relative">
      <input
        ref={setRefs}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        className="field-input pr-8"
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          onBlur?.();
        }}
        onKeyDown={onKeyDown}
      />
      {exact && ExactIcon && (
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" title={KINDS[exact.kind].label}>
          <ExactIcon className={cn("h-4 w-4", KINDS[exact.kind].icon_cls)} aria-hidden />
        </span>
      )}
      {showList && rect && createPortal(
        <ul
          id={listId}
          role="listbox"
          // Position, size and scrolling are inline, so no stylesheet rule can
          // override them; the classes only style the list.
          style={listStyle(rect)}
          className="m-0 list-none rounded-lg border border-slate-200 bg-white py-1 text-left text-sm shadow-lg"
          // Keep focus in the input while clicking an option.
          onMouseDown={(e) => e.preventDefault()}
        >
          {matches.map((s, i) => {
            const kind = KINDS[s.kind];
            const Icon = kind.icon;
            return (
              <li
                key={`${s.kind}-${s.id}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(s)}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 px-3 py-2 [@media(pointer:coarse)]:min-h-[44px]",
                  i === active ? "bg-brand-50 text-brand-800" : "text-slate-800",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon className={cn("h-4 w-4 shrink-0", kind.icon_cls)} aria-hidden />
                  <span className="truncate">{s.name}</span>
                </span>
                {kind.label && (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                      kind.badge_cls,
                    )}
                  >
                    {kind.label}
                  </span>
                )}
              </li>
            );
          })}
          {noMatchLabel !== undefined ? (
            matches.length === 0 && <li className="px-3 py-2 text-slate-500">{noMatchLabel}</li>
          ) : key !== "" && !exact && (
            <li className="flex items-center gap-2 border-t border-slate-100 px-3 py-2 text-slate-600">
              <Plus className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
              <span>
                {newLabel}: <span className="font-medium text-slate-900">{value.trim()}</span>
              </span>
            </li>
          )}
        </ul>,
        document.body,
      )}
    </div>
  );
});

function listStyle(rect: ListRect): CSSProperties {
  return {
    position: "fixed",
    zIndex: LIST_Z,
    left: rect.left,
    width: rect.width,
    top: rect.top ?? "auto",
    bottom: rect.bottom ?? "auto",
    right: "auto",
    maxHeight: rect.maxHeight,
    overflowX: "hidden",
    overflowY: "auto",
    overscrollBehavior: "contain",
    boxSizing: "border-box",
    transform: "none",
    margin: 0,
  };
}
