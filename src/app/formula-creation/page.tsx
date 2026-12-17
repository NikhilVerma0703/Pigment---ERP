import type { Metadata } from "next";
import { FlaskConical } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { FormulaForm } from "@/components/formula/FormulaForm";
import { FormulaEntries } from "@/components/formula/FormulaEntries";
import { getFormulaForEdit } from "@/lib/formula/edit";
import { formulaCreationHref, parseFormulaCreationView } from "@/lib/formula/entries-url";
import { getFormulaEntries, getMaterialSuggestions, getNextSerialNo } from "@/lib/formula/queries";

export const metadata: Metadata = { title: "Formula Creation" };

// Suggestions, the next S.No. and the formula entries change with every save;
// the form refreshes the page after a save, so the table updates at once.
export const dynamic = "force-dynamic";

export default async function FormulaCreationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = parseFormulaCreationView(await searchParams);
  const [suggestions, nextSerialNo, entries, editing] = await Promise.all([
    getMaterialSuggestions(),
    getNextSerialNo(),
    getFormulaEntries({ page: view.page, formula: view.formula }),
    view.edit ? getFormulaForEdit(view.edit) : Promise.resolve(null),
  ]);
  // Every saved formula name, once each (the material suggestions list them first).
  const formulaNames = suggestions.filter((s) => s.kind === "formula");

  return (
    <>
      <PageHeader icon={FlaskConical} title="Formula Creation" />
      {view.edit && !editing && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          That formula no longer exists, so a new formula is shown instead.
        </p>
      )}
      {/* Keyed by the record being edited, so opening another one restarts the form with its values. */}
      <FormulaForm
        key={editing?.id ?? "new"}
        suggestions={suggestions}
        nextSerialNo={nextSerialNo}
        editing={editing ?? undefined}
        returnHref={formulaCreationHref({ page: entries.page, formula: entries.formula })}
      />

      <FormulaEntries data={entries} formulaNames={formulaNames} editingId={editing?.id} />
    </>
  );
}
