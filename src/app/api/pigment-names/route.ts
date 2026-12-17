import { getPigmentOptions } from "@/lib/production/queries";

export const dynamic = "force-dynamic";

/** GET /api/pigment-names → every formula name, then every other pigment/colour
 *  on the stock list (each A–Z): the names Pigment/Color Used accepts, and the
 *  Stock entry form's list. Re-read when a form's tab regains focus, so a name
 *  added meanwhile is offered without a reload. */
export async function GET() {
  return Response.json(await getPigmentOptions(), { headers: { "Cache-Control": "no-store" } });
}
