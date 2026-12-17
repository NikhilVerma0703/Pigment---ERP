// Slab Number Details of a Daily Production record. Slab numbers run on
// without gaps, so:
//   Printed Slabs         = Stop Slab Number − Start Slab Number + 1
//   Total Number of Slabs = Printed Slabs + Number of Slabs Not Printed
// e.g. 78676 … 78690 → 15 printed; + 3 not printed → 18 slabs.
// Pure, and shared by the form (its read-only total), the save action (which
// stores the total it works out itself) and every view of a record.

/** Up to 9 digits each, so the stored total always fits a 32-bit integer. */
export const SLAB_DIGITS = 9;
const WHOLE = /^\d{1,9}$/;

export interface SlabFields {
  startSlabNo: string;
  stopSlabNo: string;
  slabsNotPrinted: string;
}

export interface SlabDetails {
  start: number;
  stop: number;
  notPrinted: number;
  printed: number;
  total: number;
}

/** Keeps digits only (no minus sign, decimals or spaces), at most SLAB_DIGITS. */
export const slabDigits = (v: string) => v.replace(/\D/g, "").slice(0, SLAB_DIGITS);

/** Whether any of the three slab fields has something in it. */
export const slabsEntered = (v: SlabFields) => [v.startSlabNo, v.stopSlabNo, v.slabsNotPrinted].some((s) => s.trim() !== "");

/** The slab counts, or null until Start and Stop are whole numbers with Stop ≥
 *  Start. A blank Number of Slabs Not Printed counts as 0. */
export function slabTotals(v: SlabFields): SlabDetails | null {
  const start = v.startSlabNo.trim();
  const stop = v.stopSlabNo.trim();
  const notPrinted = v.slabsNotPrinted.trim() || "0";
  if (!WHOLE.test(start) || !WHOLE.test(stop) || !WHOLE.test(notPrinted)) return null;
  const s = Number(start);
  const e = Number(stop);
  if (e < s) return null;
  const n = Number(notPrinted);
  return { start: s, stop: e, notPrinted: n, printed: e - s + 1, total: e - s + 1 + n };
}

/** A saved record's slab details (all four columns), or null for a record
 *  saved without them (records from before slab details were added). */
export function savedSlabs(r: {
  startSlabNo: number | null;
  stopSlabNo: number | null;
  slabsNotPrinted: number | null;
  totalSlabs: number | null;
}): SlabDetails | null {
  if (r.startSlabNo === null || r.stopSlabNo === null || r.slabsNotPrinted === null || r.totalSlabs === null) return null;
  return {
    start: r.startSlabNo,
    stop: r.stopSlabNo,
    notPrinted: r.slabsNotPrinted,
    printed: r.stopSlabNo - r.startSlabNo + 1,
    total: r.totalSlabs,
  };
}

/** The four fields' validation messages. `required`: a new record (and an
 *  edited one already saved with slab details) must have Start and Stop; an
 *  edited record saved before slab details existed may leave all three blank. */
export function slabErrors(v: SlabFields, required: boolean): Partial<Record<keyof SlabFields, string>> {
  const out: Partial<Record<keyof SlabFields, string>> = {};
  if (!required && !slabsEntered(v)) return out;
  const start = v.startSlabNo.trim();
  const stop = v.stopSlabNo.trim();
  const notPrinted = v.slabsNotPrinted.trim();
  const whole = (s: string) => (/^\d+$/.test(s) ? (s.length > SLAB_DIGITS ? `At most ${SLAB_DIGITS} digits` : null) : "Enter a whole number (no minus sign or decimals)");
  if (!start) out.startSlabNo = "Start Slab Number is required";
  else if (whole(start)) out.startSlabNo = whole(start)!;
  if (!stop) out.stopSlabNo = "Stop Slab Number is required";
  else if (whole(stop)) out.stopSlabNo = whole(stop)!;
  if (notPrinted && whole(notPrinted)) out.slabsNotPrinted = whole(notPrinted)!;
  if (!out.startSlabNo && !out.stopSlabNo && Number(stop) < Number(start)) {
    out.stopSlabNo = "Stop Slab Number cannot be smaller than the Start Slab Number";
  }
  return out;
}

/** "78676 – 78690" */
export const slabRange = (s: SlabDetails) => `${s.start} – ${s.stop}`;
