"use client";

import { useEffect, useState } from "react";
import type { Suggestion } from "@/lib/suggestions";

/** A suggestion list kept current: the list the page was rendered with,
 *  re-read from `url` whenever the tab regains focus, so names saved meanwhile
 *  (e.g. in another tab) are known without a reload. */
export function useLiveSuggestions(initial: Suggestion[], url: string): Suggestion[] {
  const [names, setNames] = useState(initial);
  useEffect(() => setNames(initial), [initial]);
  useEffect(() => {
    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch(url, { cache: "no-store" });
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
  }, [url]);
  return names;
}
