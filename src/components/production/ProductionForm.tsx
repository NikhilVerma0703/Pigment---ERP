"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Controller,
  FormProvider,
  get,
  set,
  useForm,
  useWatch,
  type FieldErrors,
  type FieldPath,
  type Resolver,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { saveProduction } from "@/app/pigment-packing/actions";
import { emptyPigment } from "@/components/production/PigmentTable";
import { MixerSection } from "@/components/production/MixerSection";
import { defaultMaterials } from "@/components/production/MaterialsConsumption";
import { EditBanner } from "@/components/ui/EditBanner";
import { SuggestCombobox } from "@/components/ui/SuggestCombobox";
import { MAX_REGULAR_MIXERS, MIXER_SLOTS, ROYMIX_INDEX, ROYMIX_LABEL } from "@/lib/production/constants";
import { NOT_A_FORMULA, nonFormulaPigmentPaths, savedPigmentKeys } from "@/lib/production/formula-pigments";
import type { ProductionSuggestions } from "@/lib/production/queries";
import { activeMixerSlots, mixerHasDetails, productionInputSchema, type ProductionInput } from "@/lib/production/schema";
import type { Suggestion } from "@/lib/suggestions";
import { nameKey } from "@/lib/utils";

const zodResolverFor = zodResolver(productionInputSchema);
const slotLabel = (i: number) => (i === ROYMIX_INDEX ? ROYMIX_LABEL : `Mixer ${i + 1}`);

/** The formula names for Pigment/Color Used: the list the page was rendered
 *  with, re-read whenever the tab regains focus so a formula created meanwhile
 *  (e.g. in another tab) is offered without reloading. */
function useFormulaNames(initial: Suggestion[]): Suggestion[] {
  const [names, setNames] = useState(initial);
  useEffect(() => setNames(initial), [initial]);
  useEffect(() => {
    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch("/api/formula-names", { cache: "no-store" });
        if (res.ok) setNames((await res.json()) as Suggestion[]);
      } catch {
        // Offline or the server is restarting: keep the current list.
      } finally {
        busy = false;
      }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return names;
}

function defaults(date = format(new Date(), "yyyy-MM-dd")): ProductionInput {
  return {
    date,
    batchNumber: "",
    locNumber: "",
    designName: "",
    totalCycles: "",
    // "" until entered; the mixer sections open then.
    mixersUsed: "",
    roymixUsed: "NO",
    // Every slot exists from the start (regular 1 … MAX, then Roymix); only
    // the active ones are shown, validated and saved.
    mixers: Array.from({ length: MIXER_SLOTS }, () => ({
      pigments: [emptyPigment()],
      cycleTimeChanged: "NO",
      changeCount: "",
      changes: [],
      materials: defaultMaterials(),
    })),
  };
}

const TEXT_FIELDS = [
  { name: "batchNumber", label: "Batch Number", key: "batchNumbers" },
  { name: "locNumber", label: "LOC Number", key: "locNumbers" },
  { name: "designName", label: "Production Name/Design Name", key: "designNames" },
] as const;

export function ProductionForm({
  suggestions,
  editing,
}: {
  suggestions: ProductionSuggestions;
  /** A saved record opened with Edit: the form starts with its values and
   *  saving updates that record. */
  editing?: { id: string; serialNo: number; batchNumber: string; values: ProductionInput };
}) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const formulaNames = useFormulaNames(suggestions.pigments);

  // Pigment/Color Used must be a formula. An edited record may keep the names
  // it was saved with (records from before this rule can hold other names).
  const allowedKeys = useRef<Set<string>>(new Set());
  allowedKeys.current = new Set([...formulaNames.map((s) => nameKey(s.name)), ...(editing ? savedPigmentKeys(editing.values) : [])]);
  const resolver = useCallback<Resolver<ProductionInput>>(async (values, context, options) => {
    const result = await zodResolverFor(values, context, options);
    const bad = nonFormulaPigmentPaths(values, allowedKeys.current);
    if (bad.length === 0) return result;
    const errors: FieldErrors<ProductionInput> = { ...result.errors };
    for (const path of bad) if (!get(errors, path)) set(errors, path, { type: "formula", message: NOT_A_FORMULA });
    return { values: {}, errors };
  }, []);
  const materialSuggestions = {
    others: suggestions.otherMaterials,
    names: suggestions.materialNames,
    colors: suggestions.materialColors,
  };

  const methods = useForm<ProductionInput>({
    resolver,
    defaultValues: editing?.values ?? defaults(),
    mode: "onTouched",
  });
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    getValues,
    formState: { errors },
  } = methods;

  const [copyRev, setCopyRev] = useState<Record<number, number>>({});

  /** Copy All Details: the source mixer's whole form — pigment rows, cycle
   *  time changes with every entry, all materials — becomes the target's, as
   *  a deep copy so the two stay independently editable. Asks first when the
   *  target already has details. */
  const copyMixer = (from: number, to: number) => {
    const values = getValues();
    const source = values.mixers[from];
    if (!mixerHasDetails(source)) {
      toast.info(`${slotLabel(from)} has no details to copy yet.`);
      return;
    }
    if (
      mixerHasDetails(values.mixers[to]) &&
      !window.confirm(`${slotLabel(to)} already has details. Replace all of them with a copy of ${slotLabel(from)}'s details?`)
    ) {
      return;
    }
    const next = structuredClone(values);
    next.mixers[to] = structuredClone(source);
    // Rebuild the target section too, so its own UI state (an "+ Others" size
    // box, say) is set from the copied values rather than left as it was.
    setCopyRev((r) => ({ ...r, [to]: (r[to] ?? 0) + 1 }));
    // reset (not setValue) so every nested list — pigment rows, change
    // entries and their rows, material entries — is rebuilt from the copy.
    reset(next, { keepDefaultValues: true, keepErrors: true, keepTouched: true, keepIsSubmitted: true, keepSubmitCount: true });
    clearErrors(`mixers.${to}`);
    toast.success(`Copied all details from ${slotLabel(from)} to ${slotLabel(to)}.`);
  };

  // Mixer 1 … Mixer N, plus the Roymix Mixer when Roymix Used is Yes.
  const mixersRaw = (useWatch({ control, name: "mixersUsed" }) ?? "").trim();
  const roymixUsed = useWatch({ control, name: "roymixUsed" });
  const countValid = /^\d+$/.test(mixersRaw) && Number(mixersRaw) <= MAX_REGULAR_MIXERS;
  const slots = countValid ? activeMixerSlots(mixersRaw, roymixUsed) : [];

  const onSubmit = (values: ProductionInput) =>
    startSaving(async () => {
      const result = await saveProduction(values, editing?.id);
      if (!result.ok) {
        for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
          setError(field as FieldPath<ProductionInput>, { type: "server", message });
        }
        toast.error(result.error);
        return;
      }
      if (editing) {
        toast.success(`Daily production updated (S.No. ${result.serialNo})`);
        router.replace("/pigment-packing", { scroll: false });
        router.refresh();
        return;
      }
      toast.success(`Daily production saved (S.No. ${result.serialNo})`);
      reset(defaults(getValues("date")));
      window.scrollTo({ top: 0, behavior: "smooth" });
      router.refresh();
    });

  return (
    <FormProvider {...methods}>
      <form
        onSubmit={handleSubmit(onSubmit, () => toast.error("Please correct the highlighted fields."))}
        // Enter in a field must not save a half-entered record; only the button does.
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
        }}
        className="mx-auto max-w-5xl space-y-6"
        noValidate
      >
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-pacific-dark md:text-3xl">Daily Production</h1>
          <p className="mt-1 text-sm text-gray-600">Pigment Packing Details</p>
        </div>

        {editing && (
          <EditBanner label={`batch ${editing.batchNumber} (S.No. ${editing.serialNo})`} cancelHref="/pigment-packing" />
        )}

        {/* 1. Basic production details */}
        <section className="card p-5">
          <h2 className="mb-4 text-base font-semibold text-pacific-dark">Basic Production Details</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="date" className="field-label">Date</label>
              <input id="date" type="date" className="field-input" aria-invalid={!!errors.date || undefined} {...register("date")} />
              {errors.date && <p className="field-error">{errors.date.message}</p>}
            </div>
            {TEXT_FIELDS.map((f) => (
              <div key={f.name}>
                <label htmlFor={f.name} className="field-label">{f.label}</label>
                <Controller
                  control={control}
                  name={f.name}
                  render={({ field }) => (
                    <SuggestCombobox
                      id={f.name}
                      ref={field.ref}
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      suggestions={suggestions[f.key]}
                      invalid={!!errors[f.name]}
                      newLabel="New entry"
                    />
                  )}
                />
                {errors[f.name] && <p className="field-error">{errors[f.name]?.message}</p>}
              </div>
            ))}
            <div>
              <label htmlFor="totalCycles" className="field-label">Total Number of Cycles Running</label>
              <input
                id="totalCycles"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="e.g. 30"
                className="field-input tabular-nums"
                aria-invalid={!!errors.totalCycles || undefined}
                {...register("totalCycles")}
              />
              {errors.totalCycles && <p className="field-error">{errors.totalCycles.message}</p>}
            </div>
            <div>
              <label htmlFor="mixersUsed" className="field-label">Number of Mixers Used</label>
              <input
                id="mixersUsed"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="e.g. 4"
                className="field-input tabular-nums"
                aria-invalid={!!errors.mixersUsed || undefined}
                {...register("mixersUsed")}
              />
              {errors.mixersUsed && <p className="field-error">{errors.mixersUsed.message}</p>}
            </div>
            <div>
              <label htmlFor="roymixUsed" className="field-label">Roymix Used</label>
              <select id="roymixUsed" className="field-input" {...register("roymixUsed")}>
                <option value="NO">No</option>
                <option value="YES">Yes</option>
              </select>
            </div>
          </div>
        </section>

        {/* 2. Mixers */}
        {slots.length === 0 ? (
          <div className="card border-dashed px-6 py-10 text-center text-sm text-gray-500">
            {mixersRaw === "" ? (
              <>Enter the <span className="font-semibold text-gray-700">Number of Mixers Used</span> to open the mixer sections.</>
            ) : !countValid ? (
              <>Number of Mixers Used must be from 0 to {MAX_REGULAR_MIXERS}.</>
            ) : (
              <>Enter at least 1 mixer, or set <span className="font-semibold text-gray-700">Roymix Used</span> to Yes.</>
            )}
          </div>
        ) : (
          slots.map((i, k) => (
            <MixerSection
              key={`${i}-${copyRev[i] ?? 0}`}
              index={i}
              label={slotLabel(i)}
              // Every mixer before this one can be copied in (the Roymix Mixer: every regular mixer).
              copySources={slots.slice(0, k).map((s) => ({ index: s, label: slotLabel(s) }))}
              onCopyFrom={(from) => copyMixer(from, i)}
              pigmentSuggestions={formulaNames}
              materialSuggestions={materialSuggestions}
            />
          ))
        )}

        {/* 3. Save */}
        {slots.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              className="btn-secondary"
              disabled={saving}
              onClick={() => reset(editing ? editing.values : defaults(getValues("date")))}
            >
              <RotateCcw className="h-4 w-4" /> {editing ? "Discard changes" : "Clear"}
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Saving…" : editing ? "Update Production Record" : "Save Production Record"}
            </button>
          </div>
        )}
      </form>
    </FormProvider>
  );
}
