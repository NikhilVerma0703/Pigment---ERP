import Link from "next/link";
import { FileText, Pencil } from "lucide-react";
import { ProductionRecordView } from "@/components/search/RecordDetail";
import type { ProductionDetail } from "@/lib/search/types";

/** How many matching records are shown in full (slab ranges rarely overlap,
 *  so a Slab Number search normally finds exactly one). */
const MAX_SHOWN = 10;

/**
 * Daily Production Search with a Slab Number: every record whose Start … Stop
 * Slab Number range holds that slab, shown complete — basic details, Slab
 * Number Details, each mixer's pigments, cycle changes and materials — with
 * links to its Batch Details Report and to Edit.
 */
export function SlabMatches({ slab, records, back }: { slab: number; records: ProductionDetail[]; back: string }) {
  if (records.length === 0) return null;
  const shown = records.slice(0, MAX_SHOWN);
  return (
    <div className="space-y-6">
      <h2 className="text-base font-semibold text-pacific-dark">
        Complete production record{records.length === 1 ? "" : "s"} for Slab Number {slab}
      </h2>
      {shown.map((p) => (
        <article key={p.id} className="overflow-hidden rounded-lg border border-brand-200" aria-label={`Batch ${p.batchNumber}, S.No. ${p.serialNo}`}>
          <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-brand-100 bg-brand-50/70 px-4 py-3">
            <div className="min-w-0">
              <div className="font-bold text-brand-800">
                Batch {p.batchNumber} <span className="font-normal text-gray-500">· S.No. {p.serialNo}</span>
              </div>
              {p.slabs && (
                <p className="text-sm text-gray-700">
                  Slab {slab} is slab {slab - p.slabs.start + 1} of {p.slabs.printed} printed ({p.slabs.start} – {p.slabs.stop})
                </p>
              )}
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <Link href={`/searching/batch/${p.id}?back=${encodeURIComponent(back)}`} className="btn-secondary">
                <FileText className="h-4 w-4" /> Batch Details Report
              </Link>
              <Link href={`/pigment-packing?edit=${p.id}`} className="btn-secondary">
                <Pencil className="h-4 w-4" /> Edit
              </Link>
            </div>
          </header>
          <div className="p-4">
            <ProductionRecordView p={p} />
          </div>
        </article>
      ))}
      {records.length > shown.length && (
        <p className="text-sm text-gray-500">
          Showing the first {shown.length} of {records.length} records in full; the table above lists them all.
        </p>
      )}
    </div>
  );
}
