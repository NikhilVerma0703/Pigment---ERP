import { getFormulaNameOptions } from "@/lib/production/queries";

export const dynamic = "force-dynamic";

/** GET /api/formula-names → every formula name (A–Z). Formula Creation re-reads
 *  it when its tab regains focus, so a name saved meanwhile (e.g. in another
 *  tab) is known to be taken without a reload. */
export async function GET() {
  return Response.json(await getFormulaNameOptions(), { headers: { "Cache-Control": "no-store" } });
}
