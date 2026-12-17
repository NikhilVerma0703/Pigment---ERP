// Batch Details Report: one Daily Production record laid out as the plant's
// "Quartz Plant – Production / Cycle & Material Consumption Record" sheet:
//   - the header: Date, Slab Name, Batch No., cycles, mixers, the average
//     weight per slab, LOC No, cycle start / end, the slab numbers;
//   - MATERIAL / GRIT / CHEMICAL CONSUMPTION: a fixed list of rows (Grit by
//     size, Glass and Mirror chips, Resin, Powder, Silane, Cobalt, Catalyst,
//     Pigment / Colour, Other), a column per mixer (M1 … M4, Roy), the total;
//   - Pigment / Colour mixer-wise (as entered, per cycle), then the Vein.
// Pure: lib/reports/batch-sheet turns this into the one grid the screen, the
// Excel workbook and the PDF all draw.

import { round } from "@/lib/formula/calc";
import { formatCycleTime, veinText } from "@/lib/production/cycle-details";
import type { SlabDetails } from "@/lib/production/slabs";
import type { PigmentLine, ProductionDetail } from "@/lib/search/types";
import { nameKey } from "@/lib/utils";

export interface BatchMaterialRow {
  key: string;
  /** Material Type: Grit, Glass, Mirror, Resin, Powder, Silane, Cobalt, Catalyst, Other. */
  type: string;
  /** Size, e.g. "0.1 - 0.4", "6 ~ 8", "400 #"; for Silane, Cobalt and
   *  Catalyst the percentage of resin, e.g. "1.00". */
  size: string;
  /** Material / Grit Name (with the colour, if any). */
  name: string;
  /** kg per mixer column (see BatchReport.columns); null = that mixer used none. */
  perMixer: (number | null)[];
  /** Per Mixer weight = total consumption, in kg. */
  totalKg: number;
  /** Silane, Cobalt, Catalyst: Size holds a percentage. */
  percent: boolean;
}

export interface BatchPigmentRow {
  key: string;
  name: string;
  /** kg consumed per mixer column (per-cycle quantity × the cycles it ran). */
  perMixer: (number | null)[];
  totalKg: number;
}

export interface BatchReport {
  id: string;
  serialNo: number;
  batchNumber: string;
  /** yyyy-mm-dd */
  date: string;
  locNumber: string;
  designName: string;
  /** "29/10/2026 08:30"; "" when not entered. */
  cycleStart: string;
  cycleEnd: string;
  totalCycles: number;
  /** Mixers that ran: regular mixers plus the Roymix Mixer. */
  mixerCount: number;
  /** Null for a record saved before slab details were added. */
  slabs: SlabDetails | null;
  /** Total consumption ÷ Total Slab (kg per slab); null without slab details. */
  averageKg: number | null;
  /** Mixer columns: "M1" … "M4" (more when more regular mixers ran), "Roy". */
  columns: string[];
  /** Grit … Catalyst, in sheet order. */
  materialRows: BatchMaterialRow[];
  /** One row per pigment / colour (at least one, blank when none). */
  pigmentRows: BatchPigmentRow[];
  pigmentTotalKg: number;
  /** "+ Others" materials (at least one row, blank when none). */
  otherRows: BatchMaterialRow[];
  /** kg per mixer column over every row above. */
  columnTotals: number[];
  totalKg: number;
  /** Mixer-wise pigment details: M 1 … M 4 (more when used), Roy when used. */
  mixerPigments: { label: string; text: string }[];
  veinRobo: string;
  veinDistributor: string;
}

const kg6 = (n: number) => round(n, 6);

/** Grit rows always shown, then the sizes that appear only when used, in order. */
const GRIT_ROWS = ["0.1–0.4", "0.3–0.7", "0.6–1.2", "1.2–2.5", "2.5–4.0", "4.0–6.0"];
const GRIT_ORDER = ["0.1–0.2", "0.1–0.4", "0.3–0.7", "0.6–1.2", "0.6–1.2–2.5", "1.2–2.5", "2.5–4.0", "4.0–6.0"];
/** Grit sizes that are glass or mirror chips: their own Glass and Mirror rows. */
const CHIP_SIZES = ["6–8", "8–16", "16–30"];
const POWDER_ROWS = ["400#"];
const POWDER_ORDER = ["400#", "325#"];
const PERCENT_TYPES = [
  ["SILANE", "Silane"],
  ["COBALT", "Cobalt"],
  ["CATALYST", "Catalyst"],
] as const;

/** "0.1–0.4" → "0.1 - 0.4"; chips "6–8" → "6 ~ 8"; "400#" → "400 #". */
function sizeText(size: string, chip = false): string {
  return size
    .replace(/\s*[–-]\s*/g, chip ? " ~ " : " - ")
    .replace(/(\d)\s*#/g, "$1 #")
    .trim();
}

/** 1 → "1.00", 0.1 → "0.10", 0.125 → "0.125". */
const percentText = (p: number) => p.toFixed(Math.max(2, (String(p).split(".")[1] ?? "").length));

/** "SW SAND: 12.084 kg + PM 1: 1.325 kg", quantities as entered. */
function linesText(lines: PigmentLine[]): string {
  return lines.map((l) => `${l.name}: ${round(l.quantity, 3)} ${l.unit === "GM" ? "gm" : "kg"}`).join(" + ");
}

/** "Cycles 1–8", "Cycle 5", "Cycles 1–4, 13–16". */
function cyclesLabel(ranges: [number, number][]): string {
  const one = ranges.length === 1 && ranges[0][0] === ranges[0][1];
  return `${one ? "Cycle" : "Cycles"} ${ranges.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(", ")}`;
}

/** A mixer's pigments as entered: the base rows, then each cycle range when
 *  the cycle time changed ("Cycles 1–8: … | Cycles 9–16: …"). */
function mixerPigmentText(m: ProductionDetail["mixers"][number], totalCycles: number): string {
  if (m.changes.length === 0) return linesText(m.pigments);
  // The base rows ran for the cycles no change entry covers.
  const covered = new Set<number>();
  for (const c of m.changes) for (let n = c.fromCycle; n <= Math.min(c.toCycle, totalCycles); n++) covered.add(n);
  const base: [number, number][] = [];
  for (let n = 1; n <= totalCycles; n++) {
    if (covered.has(n)) continue;
    const last = base[base.length - 1];
    if (last && last[1] === n - 1) last[1] = n;
    else base.push([n, n]);
  }
  const parts = [
    ...(base.length > 0 && m.pigments.length > 0 ? [{ from: base[0][0], text: `${cyclesLabel(base)}: ${linesText(m.pigments)}` }] : []),
    ...m.changes.map((c) => ({ from: c.fromCycle, text: `${cyclesLabel([[c.fromCycle, c.toCycle]])}: ${linesText(c.pigments) || "—"}` })),
  ];
  return parts
    .sort((a, b) => a.from - b.from)
    .map((p) => p.text)
    .join(" | ");
}

export function buildBatchReport(d: ProductionDetail): BatchReport {
  // ---- Mixer columns ------------------------------------------------------
  // Regular mixers are "Mixer N" with order N; the Roymix Mixer has order 1000.
  const regular = d.mixers.filter((m) => m.order < 1000).map((m) => m.order);
  const regularCols = Math.max(4, ...regular);
  const columns = [...Array.from({ length: regularCols }, (_, i) => `M${i + 1}`), "Roy"];
  const colOf = (order: number) => (order < 1000 ? order - 1 : regularCols);
  const blankCols = () => columns.map((): number | null => null);

  // ---- Materials ----------------------------------------------------------
  type Group = BatchMaterialRow & { at: number };
  const groups = new Map<string, Group>();
  const percents = new Map<string, Set<number>>();
  let seen = 0;
  const groupFor = (key: string, init: Omit<BatchMaterialRow, "key" | "perMixer" | "totalKg">) => {
    let g = groups.get(key);
    if (!g) {
      g = { key, ...init, perMixer: blankCols(), totalKg: 0, at: seen++ };
      groups.set(key, g);
    }
    return g;
  };

  for (const m of d.mixers) {
    const col = colOf(m.order);
    for (const x of m.materials) {
      const name = [x.itemName, x.color].filter((v) => v.trim()).join(" ");
      let g: Group;
      if (x.category === "GRIT" && CHIP_SIZES.includes(x.size)) {
        const type = /mirror/i.test(`${x.itemName} ${x.name}`) ? "Mirror" : "Glass";
        g = groupFor(`${type}|${x.size}|${nameKey(name)}`, { type, size: x.size, name, percent: false });
      } else if (x.category === "GRIT" || x.category === "POWDER") {
        const type = x.category === "GRIT" ? "Grit" : "Powder";
        g = groupFor(`${type}|${x.size}|${nameKey(name)}`, { type, size: x.size, name, percent: false });
      } else if (x.category === "RESIN") {
        g = groupFor(`Resin||${nameKey(name)}`, { type: "Resin", size: "", name, percent: false });
      } else if (x.category === "OTHER") {
        const other = [x.name, x.itemName].filter((v) => v.trim()).join(" ");
        g = groupFor(`Other||${nameKey(other)}`, { type: "Other", size: "", name: other, percent: false });
      } else {
        const type = PERCENT_TYPES.find(([c]) => c === x.category)![1];
        g = groupFor(`${type}||${nameKey(x.itemName)}`, { type, size: "", name: x.itemName.trim(), percent: true });
        if (x.percent !== null) percents.set(g.key, (percents.get(g.key) ?? new Set()).add(x.percent));
      }
      g.perMixer[col] = kg6((g.perMixer[col] ?? 0) + x.kg);
    }
  }

  const finish = (g: Group | undefined, type: string, size: string, percent: boolean): BatchMaterialRow => {
    const perMixer = g ? g.perMixer : blankCols();
    // Silane, Cobalt and Catalyst show 0 for a mixer that used none, as the sheet does.
    const cells = percent ? perMixer.map((v) => v ?? 0) : perMixer;
    return {
      key: g?.key ?? `${type}|${size}|`,
      type,
      size: percent
        ? [...(percents.get(g?.key ?? "") ?? [])].sort((a, b) => a - b).map(percentText).join(" / ")
        : sizeText(size, type === "Glass" || type === "Mirror"),
      name: g?.name ?? "",
      perMixer: cells,
      totalKg: kg6(cells.reduce<number>((a, v) => a + (v ?? 0), 0)),
      percent,
    };
  };
  /** The rows of one type (and size), in first-seen order; one blank row when
   *  the batch used none and the row is a fixed one. */
  const rowsOf = (type: string, size: string, fixed: boolean, percent = false): BatchMaterialRow[] => {
    const found = [...groups.values()]
      .filter((g) => g.type === type && (percent || type === "Resin" || type === "Other" || g.size === size))
      .sort((a, b) => a.at - b.at);
    if (found.length === 0) return fixed ? [finish(undefined, type, size, percent)] : [];
    return found.map((g) => finish(g, type, size, percent));
  };
  /** Sizes of a type: the preset order, then any other size A–Z. */
  const sizesOf = (type: string, order: string[]) => {
    const used = new Set([...groups.values()].filter((g) => g.type === type).map((g) => g.size));
    const extra = [...used].filter((s) => !order.includes(s)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return [...order.filter((s) => used.has(s) || (type === "Grit" ? GRIT_ROWS : POWDER_ROWS).includes(s)), ...extra];
  };

  const materialRows: BatchMaterialRow[] = [
    ...sizesOf("Grit", GRIT_ORDER).flatMap((s) => rowsOf("Grit", s, GRIT_ROWS.includes(s))),
    ...CHIP_SIZES.flatMap((s) => rowsOf("Glass", s, true)),
    ...CHIP_SIZES.flatMap((s) => rowsOf("Mirror", s, true)),
    ...rowsOf("Resin", "", true),
    ...sizesOf("Powder", POWDER_ORDER).flatMap((s) => rowsOf("Powder", s, POWDER_ROWS.includes(s))),
    ...PERCENT_TYPES.flatMap(([, type]) => rowsOf(type, "", true, true)),
  ];
  const otherRows = rowsOf("Other", "", true);

  // ---- Pigments / colours -------------------------------------------------
  const pigments = new Map<string, BatchPigmentRow>();
  for (const m of d.mixers) {
    const col = colOf(m.order);
    for (const l of [...m.pigments, ...m.changes.flatMap((c) => c.pigments)]) {
      const key = nameKey(l.name);
      let p = pigments.get(key);
      if (!p) pigments.set(key, (p = { key, name: l.name, perMixer: blankCols(), totalKg: 0 }));
      p.perMixer[col] = kg6((p.perMixer[col] ?? 0) + l.consumedKg);
    }
  }
  const pigmentRows: BatchPigmentRow[] =
    pigments.size > 0
      ? [...pigments.values()].map((p) => ({ ...p, totalKg: kg6(p.perMixer.reduce<number>((a, v) => a + (v ?? 0), 0)) }))
      : [{ key: "none", name: "", perMixer: blankCols(), totalKg: 0 }];
  const pigmentTotalKg = kg6(pigmentRows.reduce((a, p) => a + p.totalKg, 0));

  // ---- Totals -------------------------------------------------------------
  const all = [...materialRows, ...pigmentRows, ...otherRows];
  const columnTotals = columns.map((_, i) => kg6(all.reduce((a, r) => a + (r.perMixer[i] ?? 0), 0)));
  const totalKg = kg6(all.reduce((a, r) => a + r.totalKg, 0));

  // ---- Mixer-wise pigments ------------------------------------------------
  const byCol = new Map(d.mixers.map((m) => [colOf(m.order), m]));
  const mixerPigments = Array.from({ length: regularCols }, (_, i) => {
    const m = byCol.get(i);
    return { label: `M ${i + 1}`, text: m ? mixerPigmentText(m, d.totalCycles) : "" };
  });
  const roy = byCol.get(regularCols);
  if (roy) mixerPigments.push({ label: "Roy", text: mixerPigmentText(roy, d.totalCycles) });

  return {
    id: d.id,
    serialNo: d.serialNo,
    batchNumber: d.batchNumber,
    date: d.date,
    locNumber: d.locNumber,
    designName: d.designName,
    cycleStart: formatCycleTime(d.cycleStartAt),
    cycleEnd: formatCycleTime(d.cycleEndAt),
    totalCycles: d.totalCycles,
    mixerCount: d.mixers.length,
    slabs: d.slabs,
    averageKg: d.slabs && d.slabs.total > 0 ? round(totalKg / d.slabs.total, 4) : null,
    columns,
    materialRows,
    pigmentRows,
    pigmentTotalKg,
    otherRows,
    columnTotals,
    totalKg,
    mixerPigments,
    veinRobo: veinText(d.veinRobo),
    veinDistributor: veinText(d.veinDistributor),
  };
}

/** For file names: the batch number with anything unsafe replaced. */
export const batchFileStem = (r: BatchReport) => `batch-report_${r.batchNumber.replace(/[^\w.-]+/g, "-")}_${r.date}`;
