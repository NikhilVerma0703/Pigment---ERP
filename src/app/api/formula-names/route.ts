import { getFormulaNameOptions } from "@/lib/production/queries";

export const dynamic = "force-dynamic";

/** GET /api/formula-names → every formula name (A–Z) for the Pigment/Color Used
 *  fields. The Daily Production form re-reads it when its tab regains focus, so
 *  a formula created meanwhile (e.g. in another tab) is offered without a reload. */
export async function GET() {
  return Response.json(await getFormulaNameOptions(), { headers: { "Cache-Control": "no-store" } });
}
