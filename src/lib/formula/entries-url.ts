// The Formula Creation URL. ?edit=<id> opens a saved formula in the form;
// ?page= and ?formula= are the Formula Entries table's page and its Formula
// Name filter. Kept in the URL so a view survives a refresh, Back works, and
// Edit / Cancel / Update return to the same page of the table. Shared by the
// page (server) and the table, its row actions and the form (client).

export const FORMULA_CREATION_PATH = "/formula-creation";

export interface FormulaCreationView {
  edit?: string;
  page?: number;
  formula?: string;
}

/** "edit=…&formula=…&page=…" — empty parts left out, page 1 implied. */
export function formulaCreationQuery({ edit, page, formula }: FormulaCreationView = {}): string {
  const p = new URLSearchParams();
  if (edit) p.set("edit", edit);
  if (formula) p.set("formula", formula);
  if (page && page > 1) p.set("page", String(page));
  return p.toString();
}

export function formulaCreationHref(view: FormulaCreationView = {}): string {
  const q = formulaCreationQuery(view);
  return q ? `${FORMULA_CREATION_PATH}?${q}` : FORMULA_CREATION_PATH;
}

type Params = Record<string, string | string[] | undefined>;

/** The view from the URL: a page that is not a whole number ≥ 1 reads as 1. */
export function parseFormulaCreationView(params: Params): { edit?: string; page: number; formula: string } {
  const one = (k: string) => {
    const v = params[k];
    return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
  };
  const page = Number(one("page"));
  return {
    edit: one("edit") || undefined,
    page: Number.isInteger(page) && page > 0 ? page : 1,
    formula: one("formula").slice(0, 120),
  };
}
