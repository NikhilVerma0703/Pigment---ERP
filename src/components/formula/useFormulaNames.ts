"use client";

import { useEffect, useState } from "react";
import type { Suggestion } from "@/lib/suggestions";

/** Every saved formula name, once each: the list the page was rendered with,
 *  re-read from `/api/formula-names` whenever the tab regains focus, so a
 *  formula created meanwhile (e.g. in another tab) is known without a reload.
 *  Used by Pigment/Color Used (only these names are offered) and by Formula
 *  Creation (these names cannot be used again). */
export function useFormulaNames(initial: Suggestion[]): Suggestion[] {
  const [names, setNames] = useState(initial);
  useEffect(() => setNames(initial), [initial]);
  useEffect(() => {
    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch("/api/formula-names", { cache: "no-store" });
        if (res.ok) setNames((await res.json()) as Suggestion[]);
      } catch {
        // Offline or the server is restarting: keep the current list.
      } finally {
        busy = false;
      }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return names;
}
