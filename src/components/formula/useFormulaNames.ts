"use client";

import { useLiveSuggestions } from "@/components/ui/useLiveSuggestions";
import type { Suggestion } from "@/lib/suggestions";

/** Every saved formula name, once each, kept current (`/api/formula-names`).
 *  Formula Creation uses it: these names cannot be used again. */
export function useFormulaNames(initial: Suggestion[]): Suggestion[] {
  return useLiveSuggestions(initial, "/api/formula-names");
}

/** Pigment/Color Used options, kept current (`/api/pigment-names`): every
 *  formula, then every pigment/colour on the stock list that is not a formula. */
export function usePigmentNames(initial: Suggestion[]): Suggestion[] {
  return useLiveSuggestions(initial, "/api/pigment-names");
}
