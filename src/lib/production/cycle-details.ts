// Cycle Start / End Date & Time and the Vein details (ROBO, Distributor) of a
// Daily Production record. All four are optional.
//
// A cycle time is entered as a local date and time ("2026-10-29T08:30", the
// value of an <input type="datetime-local">) and stored as that same instant in
// UTC, so it reads back exactly as entered whatever the server's time zone.
// Pure, and shared by the form, the save action and every view of a record.

/** "yyyy-MM-ddTHH:mm", as a datetime-local input gives it. */
export const DATETIME_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;

/** At most this many characters in a vein field. */
export const VEIN_MAX = 120;

/** What a blank vein field prints as. */
export const NO_VEIN = "NO VEIN";

export interface CycleFields {
  cycleStartAt: string;
  cycleEndAt: string;
}

/** A form value → the Date to store (null when blank). Call only with a value
 *  that passed cycleTimeErrors. */
export function toStoredDateTime(value: string): Date | null {
  const v = value.trim();
  return v ? new Date(`${v}:00.000Z`) : null;
}

/** A stored Date → the form / report value "yyyy-MM-ddTHH:mm" ("" when null). */
export function fromStoredDateTime(d: Date | null): string {
  return d ? d.toISOString().slice(0, 16) : "";
}

/** "2026-10-29T08:30" → "29/10/2026 08:30" ("" when blank). */
export function formatCycleTime(value: string): string {
  if (!DATETIME_RE.test(value)) return "";
  const [day, time] = value.split("T");
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y} ${time}`;
}

/** A vein field as the report prints it. */
export const veinText = (value: string) => value.trim() || NO_VEIN;

/** The two cycle fields' validation messages: each must be a real date and
 *  time if entered, and End cannot be before Start. */
export function cycleTimeErrors(v: CycleFields): Partial<Record<keyof CycleFields, string>> {
  const out: Partial<Record<keyof CycleFields, string>> = {};
  const start = v.cycleStartAt.trim();
  const end = v.cycleEndAt.trim();
  const real = (s: string) => DATETIME_RE.test(s) && fromStoredDateTime(toStoredDateTime(s)) === s;
  if (start && !real(start)) out.cycleStartAt = "Enter a valid date and time";
  if (end && !real(end)) out.cycleEndAt = "Enter a valid date and time";
  if (!out.cycleStartAt && !out.cycleEndAt && start && end && end < start) {
    out.cycleEndAt = "Cycle End cannot be before the Cycle Start";
  }
  return out;
}
