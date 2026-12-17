import "server-only";
import { prisma } from "@/lib/prisma";
import { nameKey } from "@/lib/utils";
import { valueSuggestions, type Suggestion } from "@/lib/suggestions";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true });

export interface ProductionSuggestions {
  batchNumbers: Suggestion[];
  locNumbers: Suggestion[];
  designNames: Suggestion[];
  /** Pigment/Color Used: every formula name (A–Z), then every other
   *  pigment/colour on the stock list (A–Z). */
  pigments: Suggestion[];
  /** Names entered under "+ Add/Others" on earlier records. */
  otherMaterials: Suggestion[];
  /** Earlier entry names per material (Grit Name, Resin Name, …). */
  materialNames: Record<string, Suggestion[]>;
  /** Earlier Grit / Powder colours. */
  materialColors: Suggestion[];
}

async function distinct(column: "batchNumber" | "locNumber" | "designName"): Promise<string[]> {
  const rows = await prisma.productionRecord.findMany({
    select: { [column]: true },
    distinct: [column],
    orderBy: { [column]: "asc" },
  });
  return rows.map((r) => (r as unknown as Record<string, string>)[column]);
}

/** Earlier names, one per case-insensitive key (the first spelling seen). */
function uniqueByKey(rows: { name: string; nameKey: string }[]): string[] {
  const seen = new Map<string, string>();
  for (const r of rows) if (!seen.has(r.nameKey)) seen.set(r.nameKey, r.name);
  return [...seen.values()];
}

/**
 * Every formula saved in Formula Creation, one option per name (a name saved
 * more than once is offered once, spelt as its latest save), sorted A–Z. Read
 * fresh on every call: no limit and no cache, so a new formula appears at once.
 */
export async function getFormulaNameOptions(): Promise<Suggestion[]> {
  const formulas = await prisma.formula.findMany({
    select: { id: true, name: true, nameKey: true },
    distinct: ["nameKey"],
    orderBy: [{ nameKey: "asc" }, { createdAt: "desc" }],
  });
  return formulas.map((f) => ({ kind: "formula" as const, id: f.id, name: f.name })).sort(byName);
}

/**
 * Pigment/Color Used options: every formula name (as above), then every
 * pigment/colour on the stock list that is not a formula — ready-made colours
 * bought in and added in Stocks and Consumption (e.g. Black) — A–Z within
 * each. Only these names can be used, so every use is a stock item and its
 * consumption is deducted. No limit, no cache.
 */
export async function getPigmentOptions(): Promise<Suggestion[]> {
  const [formulas, stocks] = await Promise.all([
    getFormulaNameOptions(),
    prisma.pigmentStock.findMany({ select: { id: true, name: true, nameKey: true } }),
  ]);
  const formulaKeys = new Set(formulas.map((f) => nameKey(f.name)));
  const colors = stocks
    .filter((s) => !formulaKeys.has(s.nameKey))
    .map((s) => ({ kind: "color" as const, id: s.id, name: s.name }))
    .sort(byName);
  return [...formulas, ...colors];
}

export async function getProductionSuggestions(): Promise<ProductionSuggestions> {
  const [batchNumbers, locNumbers, designNames, pigments, others, entryNames, entryColors] = await Promise.all([
    distinct("batchNumber"),
    distinct("locNumber"),
    distinct("designName"),
    getPigmentOptions(),
    prisma.productionMaterial.findMany({
      where: { isStandard: false },
      select: { name: true, nameKey: true },
      distinct: ["nameKey"],
      orderBy: { nameKey: "asc" },
    }),
    prisma.productionMaterial.findMany({
      where: { itemName: { not: null } },
      select: { category: true, itemName: true },
      distinct: ["category", "itemName"],
      orderBy: { itemName: "asc" },
    }),
    prisma.productionMaterial.findMany({
      where: { color: { not: null } },
      select: { color: true },
      distinct: ["color"],
      orderBy: { color: "asc" },
    }),
  ]);

  return {
    batchNumbers: valueSuggestions(batchNumbers),
    locNumbers: valueSuggestions(locNumbers),
    designNames: valueSuggestions(designNames),
    pigments,
    otherMaterials: uniqueByKey(others).map((n) => ({ kind: "material" as const, id: n, name: n })),
    materialNames: entryNames.reduce<Record<string, Suggestion[]>>((acc, e) => {
      (acc[e.category] ??= []).push({ kind: "value", id: e.itemName!, name: e.itemName! });
      return acc;
    }, {}),
    materialColors: valueSuggestions(entryColors.map((c) => c.color!)),
  };
}

export interface RecentProduction {
  id: string;
  date: string;
  serialNo: number;
  batchNumber: string;
  locNumber: string;
  designName: string;
  totalCycles: number;
  mixersUsed: number;
  roymixUsed: boolean;
}

/** The latest saved Daily Production records: by production date, then by
 *  when they were saved, newest first. */
export async function getRecentProduction(limit = 10): Promise<RecentProduction[]> {
  const rows = await prisma.productionRecord.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: { id: true, date: true, serialNo: true, batchNumber: true, locNumber: true, designName: true, totalCycles: true, mixersUsed: true, roymixUsed: true },
  });
  return rows.map((r) => ({ ...r, date: r.date.toISOString().slice(0, 10) }));
}
