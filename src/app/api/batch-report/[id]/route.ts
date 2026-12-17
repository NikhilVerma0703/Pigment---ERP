import { buildBatchReport } from "@/lib/reports/batch";
import { batchReportFileName, buildBatchReportWorkbook } from "@/lib/reports/batch-excel";
import { getProductionDetail } from "@/lib/search/queries";

export const dynamic = "force-dynamic";

/** GET /api/batch-report/:id → the Batch Details Report as an .xlsx workbook
 *  ("Batch Report" and "Pigment Details" sheets; see lib/reports/batch-excel). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = id.length <= 64 ? await getProductionDetail(id) : null;
  if (!detail) return new Response("Batch not found.", { status: 404 });
  const report = buildBatchReport(detail);
  const workbook = buildBatchReportWorkbook(report);

  return new Response(await workbook.xlsx.writeBuffer(), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${batchReportFileName(report)}"`,
      "Cache-Control": "no-store",
    },
  });
}
