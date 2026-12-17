"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { slotMixer } from "@/lib/production/constants";
import { toStoredDateTime } from "@/lib/production/cycle-details";
import { NOT_ON_LIST, pigmentFields, unknownPigmentPaths } from "@/lib/production/formula-pigments";
import { isPercentCategory, materialSpec, percentQuantity, resinKg } from "@/lib/production/materials";
import { slabErrors, slabsEntered, slabTotals } from "@/lib/production/slabs";
import {
  activeMixerSlots,
  materialEntryUsed,
  productionInputSchema,
  type MaterialRowInput,
  type PigmentRowInput,
} from "@/lib/production/schema";
import { cleanName, nameKey } from "@/lib/utils";

export type SaveProductionResult =
  | { ok: true; id: string; serialNo: number }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * SAVE DAILY PRODUCTION — validates the whole form again on the server and
 * writes the record, its mixers, pigment rows, cycle changes and materials in
 * one transaction.
 *
 * S.No. is not entered on the form: a new record gets the next number (highest
 * so far + 1) inside the save transaction, and an edited record keeps its own.
 *
 * Only the active mixers are saved: Mixer 1 … Mixer N and, when Roymix Used
 * is Yes, the Roymix Mixer (the form keeps every slot so changing either
 * field does not lose typing). Blank rows are dropped.
 *
 * Every Pigment/Color Used must be a formula from Formula Creation or a
 * pigment/colour on the stock list (e.g. a ready-made colour bought in and
 * added in Stocks and Consumption), case-insensitive. It is stored under that
 * spelling and, for a formula, linked to the latest formula of that name.
 * Every such name has a stock row, so its use is deducted from stock (read
 * from this record: editing or deleting it changes the deduction with it).
 * When editing, names the record was already saved with are also accepted, so
 * records from before this rule stay editable.
 *
 * Slab Number Details: Start and Stop Slab Number are required (Stop ≥ Start,
 * whole numbers; a blank Number of Slabs Not Printed is 0). Total Number of
 * Slabs is worked out here, never taken from the form. A record saved before
 * slab details existed may be edited with them still blank.
 *
 * Cycle and Vein Details are optional; a blank one is stored as null.
 */
export async function saveProduction(raw: unknown, editId?: string): Promise<SaveProductionResult> {
  if (editId !== undefined && (typeof editId !== "string" || !editId || editId.length > 64)) {
    return { ok: false, error: "Unknown production record." };
  }
  const parsed = productionInputSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please correct the highlighted fields.", fieldErrors };
  }
  const input = parsed.data;

  // A new record must have slab details; so must an edited one that has them.
  const savedWithoutSlabs =
    !!editId && (await prisma.productionRecord.findUnique({ where: { id: editId }, select: { startSlabNo: true } }))?.startSlabNo === null;
  const slabProblems = slabErrors(input, !savedWithoutSlabs);
  if (Object.keys(slabProblems).length > 0) {
    return { ok: false, error: "Please correct the Slab Number Details.", fieldErrors: slabProblems as Record<string, string> };
  }
  const slabs = slabsEntered(input) ? slabTotals(input) : null;

  const usedKeys = [...new Set(pigmentFields(input).map((p) => nameKey(p.name)))];
  const [knownFormulas, knownStock, keptNames] = await Promise.all([
    prisma.formula.findMany({ where: { nameKey: { in: usedKeys } }, select: { nameKey: true }, distinct: ["nameKey"] }),
    prisma.pigmentStock.findMany({ where: { nameKey: { in: usedKeys } }, select: { nameKey: true } }),
    editId
      ? prisma.productionPigment.findMany({ where: { mixer: { recordId: editId } }, select: { nameKey: true }, distinct: ["nameKey"] })
      : Promise.resolve([]),
  ]);
  const unknown = unknownPigmentPaths(input, new Set([...knownFormulas, ...knownStock, ...keptNames].map((r) => r.nameKey)));
  if (unknown.length > 0) {
    return {
      ok: false,
      error: "Pigment/Color Used must be a formula from Formula Creation or a pigment/color on the stock list.",
      fieldErrors: Object.fromEntries(unknown.map((path) => [path, NOT_ON_LIST])),
    };
  }

  const mixers = activeMixerSlots(input.mixersUsed, input.roymixUsed).map((slot) => ({
    ...input.mixers[slot],
    ...slotMixer(slot),
  }));

  const filledPigments = (rows: PigmentRowInput[]) =>
    rows
      .filter((r) => r.name.trim() || r.quantity.trim())
      .map((r, i) => ({
        lineNo: i + 1,
        name: cleanName(r.name),
        nameKey: nameKey(r.name),
        unit: r.unit,
        quantity: new Prisma.Decimal(r.quantity.trim()),
      }));

  // Materials: untouched entries are dropped. `name` is the material (or the
  // custom name for Others), so totals group by it; Catalyst / Cobalt / Silane
  // quantities are recalculated here from the percentage and the mixer's resin.
  const materialRows = (rows: MaterialRowInput[]) => {
    const resin = resinKg(rows);
    const opt = (v: string) => cleanName(v) || null;
    return rows.filter(materialEntryUsed).map((r, i) => {
      const name = r.category === "OTHER" ? cleanName(r.name) : materialSpec(r.category).label;
      const pct = isPercentCategory(r.category);
      const quantity = pct ? (percentQuantity(r.percent, r.unit, resin) ?? 0) : Number(r.quantity.trim());
      return {
        lineNo: i + 1,
        category: r.category,
        name,
        nameKey: nameKey(name),
        isStandard: r.category !== "OTHER",
        size: opt(r.size),
        itemName: opt(r.itemName),
        color: opt(r.color),
        percent: pct ? new Prisma.Decimal(r.percent.trim()) : null,
        unit: r.unit,
        quantity: new Prisma.Decimal(quantity),
      };
    });
  };

  // Two new records saved at the same moment can pick the same next S.No.; the
  // unique index rejects the second, which then simply takes the following number.
  for (let attempt = 1; ; attempt++) {
    try {
      const record = await prisma.$transaction(async (tx) => {
        if (editId && !(await tx.productionRecord.findUnique({ where: { id: editId }, select: { id: true } }))) {
          throw new FieldError("", "This production record no longer exists.");
        }

        const pigmentKeys = new Set<string>();
        for (const m of mixers) {
          for (const r of m.pigments) if (r.name.trim()) pigmentKeys.add(nameKey(r.name));
          for (const c of m.changes) for (const r of c.pigments) if (r.name.trim()) pigmentKeys.add(nameKey(r.name));
        }
        const formulas = await tx.formula.findMany({
          where: { nameKey: { in: [...pigmentKeys] } },
          select: { id: true, name: true, nameKey: true },
          orderBy: { createdAt: "asc" }, // later entries win below: the latest saved formula
        });
        const formulaByKey = new Map(formulas.map((f) => [f.nameKey, f]));
        const stockNames = new Map(
          (await tx.pigmentStock.findMany({ where: { nameKey: { in: [...pigmentKeys] } }, select: { name: true, nameKey: true } })).map((s) => [s.nameKey, s.name]),
        );
        // Stored as the formula (or the stock list) spells it, linked to the formula if it is one.
        const withFormula = <T extends { name: string; nameKey: string }>(row: T) => {
          const formula = formulaByKey.get(row.nameKey);
          return { ...row, name: formula?.name ?? stockNames.get(row.nameKey) ?? row.name, formulaId: formula?.id ?? null };
        };

        // EDIT: the same record is updated in place and its mixers (with their
        // pigments, cycle changes and materials) are replaced, so nothing is
        // duplicated. Stock and consumption follow, being read from the records.
        if (editId) await tx.productionMixer.deleteMany({ where: { recordId: editId } });
        const recordData = {
          date: new Date(`${input.date}T00:00:00.000Z`),
          batchNumber: cleanName(input.batchNumber),
          locNumber: cleanName(input.locNumber),
          designName: cleanName(input.designName),
          totalCycles: Number(input.totalCycles),
          mixersUsed: Number(input.mixersUsed),
          roymixUsed: input.roymixUsed === "YES",
          startSlabNo: slabs?.start ?? null,
          stopSlabNo: slabs?.stop ?? null,
          slabsNotPrinted: slabs?.notPrinted ?? null,
          totalSlabs: slabs?.total ?? null,
          cycleStartAt: toStoredDateTime(input.cycleStartAt),
          cycleEndAt: toStoredDateTime(input.cycleEndAt),
          veinRobo: input.veinRobo.trim() || null,
          veinDistributor: input.veinDistributor.trim() || null,
        };
        const nextSerialNo = async () => {
          const { _max } = await tx.productionRecord.aggregate({ _max: { serialNo: true } });
          return (_max.serialNo ?? 0) + 1;
        };
        const created = editId
          ? await tx.productionRecord.update({ where: { id: editId }, data: recordData, select: { id: true, serialNo: true } })
          : await tx.productionRecord.create({ data: { ...recordData, serialNo: await nextSerialNo() }, select: { id: true, serialNo: true } });

        for (const m of mixers) {
          const changed = m.cycleTimeChanged === "YES";
          const mixer = await tx.productionMixer.create({
            data: {
              recordId: created.id,
              kind: m.kind,
              position: m.position,
              cycleTimeChanged: changed,
              changeCount: changed ? m.changes.length : 0,
              pigments: { create: filledPigments(m.pigments).map(withFormula) },
              materials: { create: materialRows(m.materials) },
            },
            select: { id: true },
          });

          if (!changed) continue;
          for (const [ci, c] of m.changes.entries()) {
            await tx.productionCycleChange.create({
              data: {
                mixerId: mixer.id,
                seq: ci + 1,
                fromCycle: Number(c.fromCycle),
                toCycle: Number(c.toCycle),
                pigments: {
                  create: filledPigments(c.pigments).map((p) => ({ ...withFormula(p), mixerId: mixer.id })),
                },
              },
            });
          }
        }

        return created;
      });

      revalidatePath("/pigment-packing");
      revalidatePath("/stocks-consumption");
      return { ok: true, ...record };
    } catch (err) {
      if (err instanceof FieldError) {
        return { ok: false, error: err.message, fieldErrors: err.field ? { [err.field]: err.message } : undefined };
      }
      const serialClash =
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002" &&
        err.meta?.modelName === "ProductionRecord";
      if (serialClash && !editId && attempt < 5) continue;
      console.error("saveProduction failed", err);
      return { ok: false, error: "The production record could not be saved. Please try again." };
    }
  }
}

class FieldError extends Error {
  constructor(readonly field: string, message: string) {
    super(message);
  }
}

/**
 * DELETE PRODUCTION RECORD — removes the record with its mixers, pigments,
 * cycle changes and materials. Its pigment consumption and material
 * consumption disappear with it everywhere (they are read from the records).
 */
export async function deleteProduction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof id !== "string" || !id || id.length > 64) return { ok: false, error: "Unknown production record." };
  try {
    const { count } = await prisma.productionRecord.deleteMany({ where: { id } });
    if (count === 0) return { ok: false, error: "This production record no longer exists." };
  } catch (err) {
    console.error("deleteProduction failed", err);
    return { ok: false, error: "The record could not be deleted. Please try again." };
  }
  for (const path of ["/pigment-packing", "/stocks-consumption", "/dashboard", "/searching", "/reports"]) revalidatePath(path);
  return { ok: true };
}
