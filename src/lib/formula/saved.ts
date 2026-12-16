import type { Prisma } from "@prisma/client";
import { addDays, format, parseISO } from "date-fns";

// Formulas have no entered date. Wherever a formula needs a day — "today" on
// the Dashboard, report periods, the stock history — it is the day it was
// saved (createdAt), on the server's calendar like the Dashboard's "today".

/** yyyy-mm-dd of the day a formula was saved. */
export function savedDay(createdAt: Date): string {
  return format(createdAt, "yyyy-MM-dd");
}

/** A createdAt filter covering whole days from–to (yyyy-mm-dd; either may be
 *  left out), or undefined when neither is given. */
export function savedBetween(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: parseISO(from) } : {}),
    ...(to ? { lt: addDays(parseISO(to), 1) } : {}),
  };
}
