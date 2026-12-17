"use client";

import { Fragment, useCallback, useEffect, useRef, useState, useTransition } from "react";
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
import { MixerDivider, MixerSection } from "@/components/production/MixerSection";
import { defaultMaterials } from "@/components/production/MaterialsConsumption";
import { EditBanner } from "@/components/ui/EditBanner";
import { SuggestCombobox } from "@/components/ui/SuggestCombobox";
import { usePigmentNames } from "@/components/formula/useFormulaNames";
import { MAX_REGULAR_MIXERS, MIXER_SLOTS, ROYMIX_INDEX, ROYMIX_LABEL } from "@/lib/production/constants";
import { NO_VEIN, VEIN_MAX } from "@/lib/production/cycle-details";
import { NOT_ON_LIST, savedPigmentKeys, unknownPigmentPaths } from "@/lib/production/formula-pigments";
import type { ProductionSuggestions } from "@/lib/production/queries";
import { activeMixerSlots, mixerHasDetails, productionInputSchema, type ProductionInput } from "@/lib/production/schema";
import { slabDigits, slabErrors, slabsEntered, slabTotals, type SlabFields } from "@/lib/production/slabs";
import type { Suggestion } from "@/lib/suggestions";
import { nameKey } from "@/lib/utils";

const zodResolverFor = zodResolver(productionInputSchema);
const slotLabel = (i: number) => (i === ROYMIX_INDEX ? ROYMIX_LABEL : `Mixer ${i + 1}`);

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
    startSlabNo: "",
    stopSlabNo: "",
    slabsNotPrinted: "",
    cycleStartAt: "",
    cycleEndAt: "",
    veinRobo: "",
    veinDistributor: "",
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

const SLAB_FIELDS: { name: keyof SlabFields; label: string; placeholder: string }[] = [
  { name: "startSlabNo", label: "Start Slab Number", placeholder: "e.g. 78676" },
  { name: "stopSlabNo", label: "Stop Slab Number", placeholder: "e.g. 78690" },
  { name: "slabsNotPrinted", label: "Number of Slabs Not Printed", placeholder: "e.g. 3 (blank = 0)" },
];

const CYCLE_FIELDS: { name: "cycleStartAt" | "cycleEndAt"; label: string }[] = [
  { name: "cycleStartAt", label: "Cycle Start Date & Time" },
  { name: "cycleEndAt", label: "Cycle End Date & Time" },
];

const VEIN_FIELDS: { name: "veinRobo" | "veinDistributor"; label: string }[] = [
  { name: "veinRobo", label: "Vein – ROBO" },
  { name: "veinDistributor", label: "Vein – Distributor" },
];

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
  const formulaNames = usePigmentNames(suggestions.pigments);

  // Pigment/Color Used must be a formula or a stock-list pigment/colour. An edited record may keep the names
  // it was saved with (records from before this rule can hold other names).
  const allowedKeys = useRef<Set<string>>(new Set());
  allowedKeys.current = new Set([...formulaNames.map((s) => nameKey(s.name)), ...(editing ? savedPigmentKeys(editing.values) : [])]);
  // Slab Number Details are required, except when editing a record saved
  // before they existed (it may stay without them).
  const slabsRequired = useRef(true);
  slabsRequired.current = !editing || slabsEntered(editing.values);
  const resolver = useCallback<Resolver<ProductionInput>>(async (values, context, options) => {
    const result = await zodResolverFor(values, context, options);
    const extra: [string, string, string][] = [
      ...unknownPigmentPaths(values, allowedKeys.current).map((path): [string, string, string] => [path, "formula", NOT_ON_LIST]),
      ...Object.entries(slabErrors(values, slabsRequired.current)).map(([path, message]): [string, string, string] => [path, "slab", message]),
    ];
    if (extra.length === 0) return result;
    const errors: FieldErrors<ProductionInput> = { ...result.errors };
    for (const [path, type, message] of extra) if (!get(errors, path)) set(errors, path, { type, message });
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
    getFieldState,
    trigger,
    formState: { errors },
  } = methods;

  // Total Number of Slabs follows the three slab fields as they are typed.
  const [startSlabNo, stopSlabNo, slabsNotPrinted] = useWatch({ control, name: ["startSlabNo", "stopSlabNo", "slabsNotPrinted"] });
  const slabValues = { startSlabNo: startSlabNo ?? "", stopSlabNo: stopSlabNo ?? "", slabsNotPrinted: slabsNotPrinted ?? "" };
  const slabs = slabTotals(slabValues);
  // A Stop error ("cannot be smaller…") is re-checked when Start changes.
  useEffect(() => {
    if (getFieldState("stopSlabNo").error) void trigger("stopSlabNo");
  }, [startSlabNo, getFieldState, trigger]);
  // Likewise a Cycle End error ("cannot be before…") when Cycle Start changes.
  const cycleStartAt = useWatch({ control, name: "cycleStartAt" });
  useEffect(() => {
    if (getFieldState("cycleEndAt").error) void trigger("cycleEndAt");
  }, [cycleStartAt, getFieldState, trigger]);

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
          {/* Row 1: Date, Batch Number, LOC Number, Production Name/Design Name */}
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
          </div>
          {/* Row 2: Total Number of Cycles Running, Number of Mixers Used, Roymix Used */}
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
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

          {/* Row 3: Slab Number Details */}
          <div className="mt-6 border-t border-gray-100 pt-5" role="group" aria-labelledby="slab-details-heading">
            <h3 id="slab-details-heading" className="mb-4 text-left text-sm font-semibold text-gray-800">Slab Number Details</h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {SLAB_FIELDS.map((f) => (
                <div key={f.name}>
                  <label htmlFor={f.name} className="field-label">{f.label}</label>
                  <Controller
                    control={control}
                    name={f.name}
                    render={({ field }) => (
                      <input
                        id={f.name}
                        ref={field.ref}
                        name={field.name}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={f.placeholder}
                        className="field-input tabular-nums"
                        aria-invalid={!!errors[f.name] || undefined}
                        value={field.value}
                        // Digits only: no minus sign, decimals or spaces can be entered.
                        onChange={(e) => field.onChange(slabDigits(e.target.value))}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                  {errors[f.name] && <p className="field-error">{errors[f.name]?.message}</p>}
                </div>
              ))}
              <div>
                <label htmlFor="totalSlabs" className="field-label">Total Number of Slabs</label>
                <input
                  id="totalSlabs"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  className="field-input cursor-default bg-gray-50 font-semibold tabular-nums text-brand-800 focus:ring-0"
                  value={slabs ? String(slabs.total) : ""}
                  placeholder="Calculated"
                  aria-describedby="totalSlabs-hint"
                />
                <p id="totalSlabs-hint" className="mt-1 text-xs text-gray-500" aria-live="polite">
                  {slabs
                    ? `${slabs.printed} printed (${slabs.stop} − ${slabs.start} + 1) + ${slabs.notPrinted} not printed`
                    : "Printed (Stop − Start + 1) + Not Printed"}
                </p>
              </div>
            </div>
          </div>

          {/* Row 4: Cycle and Vein Details (all optional) */}
          <div className="mt-6 border-t border-gray-100 pt-5" role="group" aria-labelledby="cycle-vein-heading">
            <h3 id="cycle-vein-heading" className="mb-4 text-left text-sm font-semibold text-gray-800">
              Cycle and Vein Details <span className="font-normal text-gray-500">(optional)</span>
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {CYCLE_FIELDS.map((f) => (
                <div key={f.name}>
                  <label htmlFor={f.name} className="field-label">{f.label}</label>
                  <input
                    id={f.name}
                    type="datetime-local"
                    className="field-input tabular-nums"
                    aria-invalid={!!errors[f.name] || undefined}
                    {...register(f.name)}
                  />
                  {errors[f.name] && <p className="field-error">{errors[f.name]?.message}</p>}
                </div>
              ))}
              {VEIN_FIELDS.map((f) => (
                <div key={f.name}>
                  <label htmlFor={f.name} className="field-label">{f.label}</label>
                  <input
                    id={f.name}
                    type="text"
                    autoComplete="off"
                    maxLength={VEIN_MAX}
                    placeholder={`Blank = ${NO_VEIN}`}
                    className="field-input"
                    aria-invalid={!!errors[f.name] || undefined}
                    {...register(f.name)}
                  />
                  {errors[f.name] && <p className="field-error">{errors[f.name]?.message}</p>}
                </div>
              ))}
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
          // A wide gap with a divider line between mixers, so each one reads as its own block.
          <div>
            {slots.map((i, k) => (
              <Fragment key={i}>
                {k > 0 && <MixerDivider />}
                <MixerSection
                  key={copyRev[i] ?? 0}
                  index={i}
                  label={slotLabel(i)}
                  // Every mixer before this one can be copied in (the Roymix Mixer: every regular mixer).
                  copySources={slots.slice(0, k).map((s) => ({ index: s, label: slotLabel(s) }))}
                  onCopyFrom={(from) => copyMixer(from, i)}
                  pigmentSuggestions={formulaNames}
                  materialSuggestions={materialSuggestions}
                />
              </Fragment>
            ))}
          </div>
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
