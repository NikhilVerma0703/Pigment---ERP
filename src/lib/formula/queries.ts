import "server-only";
import { prisma } from "@/lib/prisma";
import { formatQty } from "@/lib/formula/calc";
import { formulaTypeLabel } from "@/lib/formula/constants";
import type { Suggestion } from "@/lib/suggestions";
import { nameKey } from "@/lib/utils";

/** Every saved formula, A–Z, as suggestions. */
export async function getFormulaSuggestions(): Promise<Suggestion[]> {
  const formulas = await prisma.formula.findMany({ select: { id: true, name: true }, distinct: ["nameKey"], orderBy: [{ nameKey: "asc" }, { createdAt: "desc" }] });
  return formulas.map((f) => ({ kind: "formula" as const, id: f.id, name: f.name }));
}

/** Everything the "Material/Color Name" field can suggest: every saved
 *  formula (usable as an ingredient of another formula) and every material or
 *  colour entered before. A name that is both a formula and a material is
 *  offered once, as the formula — that is what the save action resolves it to. */
export async function getMaterialSuggestions(): Promise<Suggestion[]> {
  const [formulas, materials] = await Promise.all([
    prisma.formula.findMany({ select: { id: true, name: true, nameKey: true }, distinct: ["nameKey"], orderBy: [{ nameKey: "asc" }, { createdAt: "desc" }] }),
    prisma.material.findMany({ select: { id: true, name: true, nameKey: true }, orderBy: { name: "asc" } }),
  ]);
  const formulaKeys = new Set(formulas.map((f) => f.nameKey));
  return [
    ...formulas.map((f) => ({ kind: "formula" as const, id: f.id, name: f.name })),
    ...materials
      .filter((m) => !formulaKeys.has(m.nameKey))
      .map((m) => ({ kind: "material" as const, id: m.id, name: m.name })),
  ];
}

export async function getNextSerialNo(): Promise<number> {
  const { _max } = await prisma.formula.aggregate({ _max: { serialNo: true } });
  return (_max.serialNo ?? 0) + 1;
}

/** Formula entries shown per page on Formula Creation. */
export const FORMULA_PAGE_SIZE = 25;

export interface FormulaEntry {
  id: string;
  serialNo: number;
  name: string;
  typeLabel: string;
  /** "TiO2 23 kg, Yellow 22 kg" — quantities as entered. */
  ingredients: string;
  totalUsedKg: number;
  requiredKg: number;
  rate: number;
  mixing: string;
}

export interface FormulaEntriesPage {
  rows: FormulaEntry[];
  /** Entries matching the filter (all formulas when there is none). */
  total: number;
  /** 1-based; a page past the end shows the last page. */
  page: number;
  pageCount: number;
  pageSize: number;
  /** The Formula Name filter as applied ("" for none). */
  formula: string;
}

/**
 * Every saved formula, newest saved first, one page at a time. With
 * `formula`, only the entries saved under that name (matched like every
 * other name: case and extra spaces ignored), so a formula created several
 * times shows each time.
 */
export async function getFormulaEntries({ page = 1, formula = "" }: { page?: number; formula?: string } = {}): Promise<FormulaEntriesPage> {
  const key = nameKey(formula);
  const where = key ? { nameKey: key } : {};
  const total = await prisma.formula.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / FORMULA_PAGE_SIZE));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);

  const rows = await prisma.formula.findMany({
    where,
    // id last, so entries saved in the same instant never swap between pages.
    orderBy: [{ createdAt: "desc" }, { serialNo: "desc" }, { id: "asc" }],
    skip: (current - 1) * FORMULA_PAGE_SIZE,
    take: FORMULA_PAGE_SIZE,
    select: {
      id: true,
      serialNo: true,
      name: true,
      formulaType: true,
      mixingHours: true,
      mixingMinutes: true,
      totalQuantityUsedKg: true,
      totalQuantityRequiredKg: true,
      consumptionRate: true,
      items: { orderBy: { lineNo: "asc" }, select: { name: true, unit: true, quantity: true } },
    },
  });
  const num = (d: { toString(): string }) => Number(d.toString());
  return {
    rows: rows.map((f) => ({
      id: f.id,
      serialNo: f.serialNo,
      name: f.name,
      typeLabel: formulaTypeLabel(f.formulaType),
      ingredients: f.items.map((i) => `${i.name} ${formatQty(num(i.quantity))} ${i.unit === "GM" ? "gm" : "kg"}`).join(", "),
      totalUsedKg: num(f.totalQuantityUsedKg),
      requiredKg: num(f.totalQuantityRequiredKg),
      rate: num(f.consumptionRate),
      mixing: `${f.mixingHours} h ${f.mixingMinutes} min`,
    })),
    total,
    page: current,
    pageCount,
    pageSize: FORMULA_PAGE_SIZE,
    formula: key ? formula.trim().replace(/\s+/g, " ") : "",
  };
}
