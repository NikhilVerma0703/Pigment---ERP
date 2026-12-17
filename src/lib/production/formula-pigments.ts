// Pigment/Color Used takes a formula from Formula Creation or a pigment/colour
// on the stock list (Stocks and Consumption). Pure and shared by the Daily
// Production form (its resolver) and the save action, so both accept and
// reject the same names.

import { activeMixerSlots, type PigmentRowInput, type ProductionInput } from "@/lib/production/schema";
import { nameKey } from "@/lib/utils";

export const NOT_ON_LIST = "Choose a formula or stock pigment/color from the list";

type PigmentFields = Pick<ProductionInput, "mixersUsed" | "roymixUsed" | "mixers">;

/** Every filled Pigment/Color Used field of the active mixers — their own rows
 *  and, when the cycle time changed, each change entry's rows — with its form path. */
export function pigmentFields(v: PigmentFields): { path: string; name: string }[] {
  const out: { path: string; name: string }[] = [];
  const add = (rows: PigmentRowInput[] | undefined, base: string) =>
    rows?.forEach((r, ri) => {
      if (r?.name?.trim()) out.push({ path: `${base}.${ri}.name`, name: r.name });
    });
  for (const slot of activeMixerSlots(v.mixersUsed ?? "", v.roymixUsed ?? "NO")) {
    const m = v.mixers?.[slot];
    if (!m) continue;
    add(m.pigments, `mixers.${slot}.pigments`);
    if (m.cycleTimeChanged === "YES") m.changes?.forEach((c, ci) => add(c?.pigments, `mixers.${slot}.changes.${ci}.pigments`));
  }
  return out;
}

/** The fields whose name is not in `allowed` (case-insensitive name keys). */
export function unknownPigmentPaths(v: PigmentFields, allowed: ReadonlySet<string>): string[] {
  return pigmentFields(v)
    .filter((f) => !allowed.has(nameKey(f.name)))
    .map((f) => f.path);
}

/** Name keys of every pigment in a saved record's form values: an edited record
 *  may keep names it was saved with before this rule, even if they are not on the list. */
export function savedPigmentKeys(v: ProductionInput): Set<string> {
  const keys = new Set<string>();
  for (const m of v.mixers) {
    for (const r of m.pigments) if (r.name.trim()) keys.add(nameKey(r.name));
    for (const c of m.changes) for (const r of c.pigments) if (r.name.trim()) keys.add(nameKey(r.name));
  }
  return keys;
}
