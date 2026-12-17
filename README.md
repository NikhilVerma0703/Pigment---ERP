# Pigment ERP

ERP for the Pigment Department (quartz, slabs and tiles manufacturing).
Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS 3 + Prisma 6 + PostgreSQL
(Neon in production). Same stack and conventions as Pacific ERP. No authentication yet.

## Commands

```bash
npm run dev          # next dev
npm run build        # prisma generate && next build
npm run typecheck    # tsc --noEmit
npm run db:migrate   # prisma migrate dev — local database
npm run db:studio    # browse the database
```

Production (Neon): set `DATABASE_URL` (pooled) and `DIRECT_URL` (direct), then
`npx prisma migrate deploy`. See `.env.example`.

## Layout

```
src/app/                    routes — one folder per sidebar section
  formula-creation/         page.tsx (server) + actions.ts (saveFormula server action)
  pigment-packing/          Daily Production: page.tsx + actions.ts (saveProduction)
  stocks-consumption/       page.tsx + actions.ts (saveStock)
  searching/                page.tsx (four tabs) + actions.ts (fetchDetail)
  api/search/export/        GET → filtered results as .xlsx
  reports/                  page.tsx (three tabs)
  api/reports/download/     GET → report .xlsx for a type and period
  api/formula-names/        GET → every formula name A–Z (Formula Creation's taken names, re-read on focus)
  api/pigment-names/        GET → every formula, then every other stock-list pigment/colour, A–Z
                            (Pigment/Color Used and the Stock entry list, re-read on focus)
src/components/layout/      Sidebar, nav-items, PageHeader, ComingSoon
src/components/ui/          SuggestCombobox — free-text input with suggestions (every
                            searchable dropdown; see "Dropdowns"); DownloadPdfButton
src/components/search/      SearchFilters, DataTable, RecordDetail, SearchResults
src/components/formula/     FormulaForm, RequirementTable, FormulaEntries (paged table + filter)
src/components/stock/       StockEntryForm, StockOverview (Stock Summary table),
                            MaterialsConsumption, ConsumptionCharts (Recharts)
src/components/production/  ProductionForm, MixerSection (pigments, cycle changes,
                            materials), PigmentTable
src/lib/formula/            calc.ts (Requirement Table maths), schema.ts (zod),
                            queries.ts (suggestions, next S.No., entries pages), constants.ts,
                            entries-url.ts (?edit/?page/?formula), saved.ts (save-day helpers)
src/lib/production/         schema.ts (zod + cycle-range rules), queries.ts, constants.ts
src/lib/stock/              consumption.ts (pure rules), queries.ts (page data), schema.ts
src/lib/search/             filters.ts, queries.ts, export.ts (exceljs), types.ts
src/lib/reports/            period.ts (periods, validation), queries.ts (summaries),
                            batch.ts (Batch Details Report data), batch-sheet.ts (its grid),
                            batch-excel.ts (its .xlsx), pacific-logo.ts (header logo)
src/lib/pdf/                document.ts (shared PDF layout), batch-report.ts, pigment-detail.ts
prisma/                     schema.prisma + migrations/
```

## Formula Creation — calculation rules (`src/lib/formula/calc.ts`)

- Basic Fields: S.No. and Formula Type. Formulas have no Date field (removed, with the dates of
  existing formulas, in migration `20261216090000_formula_remove_date`). Wherever a formula needs
  a day — Dashboard "today", report periods, the stock history — it is the day it was saved
  (`created_at`, server calendar); see `src/lib/formula/saved.ts`. "Latest formula" of a name =
  the most recently saved one.

- Total Quantity Used (kg) = Σ kg quantities + Σ gm quantities ÷ 1000 (kept to 6 dp, shown to 3).
- Consumption Rate = Total Quantity Required ÷ Total Quantity Used, rounded to 3 dp.
- Required quantity per material = its quantity × the rounded rate, in its own unit, 3 dp.
- The server recomputes all of this on save; the browser's numbers are never stored.
- A material row whose name matches a saved formula is stored as a link to that formula;
  any other name becomes (or reuses) a Material.
- Formula names are unique across all formula types, case and extra spaces ignored ("arya
  gold" = "Arya Gold"). A name another formula already has shows "This Formula Name is Already
  Used." as soon as it is typed, and the formula cannot be saved until the name changes. The form
  checks every saved formula name (not just the entries table's page or filter; re-read when the
  tab regains focus), the save action checks again, and the database refuses it too: trigger
  `formulas_name_key_unique` (migration `20261217090000_formula_name_unique`), which serialises
  saves of one name so simultaneous submissions cannot both succeed. Editing a formula may keep
  its own name. Formulas saved under one name before this rule are kept and stay editable.

## Pigment Packing Details — Daily Production rules

- Basic Production Details, in two rows: (1) Date, Batch Number, LOC Number, Production
  Name/Design Name; (2) Total Number of Cycles Running, Number of Mixers Used, Roymix Used. A
  third row, the Slab Number Details subsection (`src/lib/production/slabs.ts`):
  - Start Slab Number, Stop Slab Number, Number of Slabs Not Printed (whole numbers, digits only:
    no minus sign or decimals can be typed; up to 9 digits), and Total Number of Slabs, read-only.
  - Printed Slabs = Stop − Start + 1; Total Number of Slabs = Printed + Not Printed (78676 …
    78690 with 3 not printed → 15 + 3 = 18). The total updates as any of the three changes.
  - Start and Stop are required and Stop cannot be smaller than Start; a blank Not Printed is 0.
    Records saved before slab details existed have none; editing one may leave them blank.
  - The save action works the total out itself; columns `start_slab_no`, `stop_slab_no`,
    `slabs_not_printed`, `total_slabs` on `production_records`, guarded by the check
    constraint `production_records_slabs_check` (all four or none, Stop ≥ Start, nothing
    negative, the total right).
  - Shown in Review, Edit, the Batch Details Report (screen, Excel, PDF), Searching (columns,
    Excel, and a Slab Number filter) and Reports.
- A fourth row, Cycle and Vein Details (`src/lib/production/cycle-details.ts`), all optional:
  - Cycle Start Date & Time and Cycle End Date & Time (date-and-time pickers). End cannot be
    before Start. Stored as entered (`cycle_start_at`, `cycle_end_at`: the wall-clock time kept
    as UTC, so it reads back unchanged on any server); check constraint
    `production_records_cycle_times_check`.
  - Vein – ROBO and Vein – Distributor (text, up to 120 characters; `vein_robo`,
    `vein_distributor`). A blank one prints "NO VEIN".
  - Older records have none. Shown in Review, Edit and the Batch Details Report.
- There is no S.No. field: a new record gets the next S.No. on save (highest so far + 1,
  assigned in the save transaction and retried if two saves collide); editing keeps the record's
  S.No. It still identifies records in Recent Pigment Packing Details, Searching, the Batch
  Details Report and the exports.
- "Number of Mixers Used" N shows the first N of Mixer-1, Mixer-2, Roymix Mixer. The form
  keeps all three while editing; only the first N are validated and saved.
- Each mixer section starts with a solid title bar, and consecutive mixers are separated by a
  wide gap with a dashed rule (`MixerDivider` in `MixerSection.tsx`).
- Cycle changes: entering "How Many Times It Changed" generates that many entries, each
  prefilled with a copy of the mixer's pigment rows (independent afterwards). The first
  starts at cycle 1, the last ends at the total cycles, and typing a "To" starts the next
  range on the following cycle. Ranges must be ascending, non-overlapping and within the
  total; each needs at least one pigment.
- Copy All Details From: each mixer's header has a button for every mixer shown before it
  (Mixer 2: Mixer 1; Mixer 3: Mixers 1–2; …; the Roymix Mixer: every regular mixer). It copies
  that mixer's whole form — pigment rows, Cycle Time Changed with every change entry and its
  rows, and all Materials Consumption entries (sizes, "+ Others" sizes, names, colours, units,
  percentages, quantities, extra and Others rows) — as an independent copy. If the target
  already has details it asks before replacing them; an empty source copies nothing. Copying
  only changes the form: nothing is saved until "Save Production Record".
- Blank rows are not saved: an untouched pigment row, a standard material with no
  quantity, an empty "+ Add/Others" row.
- Pigment/Color Used (each mixer's rows and every cycle-change entry's rows) is chosen from every
  formula in Formula Creation (once each, A–Z), then every other pigment/colour on the stock list
  (A–Z) — ready-made colours bought in and added in Stocks and Consumption (e.g. Black) — read
  from the database with no limit (`getPigmentOptions`). Typing filters the list (names starting
  with the text first, then names containing it). The open form re-reads the list
  (`/api/pigment-names`) whenever its tab regains focus, so a formula or colour added meanwhile
  appears without a reload.
- Only those names are accepted, by the form and again by the save action ("Choose a formula or
  stock pigment/color from the list"), so every use is a stock item and is deducted. A name is
  stored as the formula (or stock list) spells it; a formula is linked to the latest formula of
  that name (`formula_id`). Editing a record saved before this rule keeps any other names it
  already holds, but cannot add new ones.

## Stocks and Consumption rules (`src/lib/stock/consumption.ts`, `loadPigmentLedger`)

- Stock is kept for pigments/colours and formulas only (materials are consumption-only).
- Stock entry ("+ Add" rows): Pigment/Color Name lists every formula (A–Z), then every other
  pigment/colour on the stock list, then names used in Daily Production that are not on it yet —
  all of them, re-read when the tab regains focus. Any other name can be typed ("New
  pigment/color"), e.g. a market colour such as Black; stock entries are not limited to formulas.
  A name already on the list adds to its stock (case and extra spaces ignored); a new name
  creates it, and it can then be used in Pigment Packing Details.
- The page shows stock as the Stock Summary table (S.No., Pigment/Color, Initial Stock, Manual
  Additions, From Formulas, Total Stock, Used in Production, Manual Consumption, Total Consumed,
  Remaining, Remaining %, Adjust, History), with no colour swatches. Each stock row still stores a
  colour (`pigment_stocks.color`), shown only in Searching → Stock & Pigment Consumption.
- A Pigment/Color search above the table (every name on the stock list) narrows the rows: any
  part of the name, or the one row whose name is picked. Rows keep their S.No., Adjust and
  History; the footer totals the rows shown.
- Total Stock = Initial Stock + Manual Additions + Production from Formulas.
  - Manual movements are `pigment_stock_entries` rows: INITIAL (a pigment's first quantity),
    ADDITION (later entries, Adjust → + Add stock), ADJUSTMENT (signed; Adjust → − Remove stock
    writes a negative one). The Stock Summary table's Adjust writes a new row; nothing is
    overwritten. Kg and Gm are stored converted to kg.
  - Formula Creation adds stock: every saved formula adds its Total Quantity Required to its own
    name's stock (a stock row is created on first save). Its ingredients are not deducted. Formula
    names are unique, so a formula is not saved again for a new production: further production of
    it is added with the Stock Summary's Adjust (+ Add stock).
- Total Consumed = Manual Consumption + Daily Production use.
  - Manual Consumption: negative adjustments (Adjust → − Remove stock). They no longer reduce
    Total Stock.
  - Daily Production use is automatic: every Pigment/Color Used row of every mixer and every
    cycle-change entry, per-cycle quantity × the cycles it ran (total cycles, a change entry's
    own range, base rows the cycles no change covers).
- Remaining = Total Stock − Total Consumed (negative shows as Short).
- Formula production and consumption are read from their own records, never copied into stock
  rows, so re-reading or re-saving can never add or deduct twice; editing or deleting a formula
  or a production record changes stock with it.
- Transaction history: Searching → Stock & Pigment Consumption (also the History link on each
  Stock Summary row), with the running balance after each transaction. A removal shows as
  "Manual consumption" under Consumed.
- Dashboard → Pigment Details Search (and its PDF): current stock, split into used in production
  and manual consumption, plus the latest formula saved under the name. Today's Pigment
  Consumption includes stock removed by hand today. The Stock report's Current Stock sheet has
  the same columns as the Stock Summary.

## Searching (`src/lib/search`)

- Four tabs (`/searching?tab=formulas|production|pigments|materials`); filters live in the URL,
  so a search can be reloaded or shared. Text filters are partial, case-insensitive matches.
  Formula Search has no date filter (formulas have no date).
- Every result opens the complete saved record (formula or production) in a detail view.
- Daily Production Search: a Slab Number filter finds the record whose Start … Stop range holds
  that slab (the Start, the Stop or any number between). Below the results table each matching
  record is then shown complete (`SlabMatches.tsx`): basic details, Slab Number Details, each
  mixer's pigments, cycle changes and materials, with links to its Batch Details Report and Edit.
  It combines with the other filters. Results show Slab Numbers, Not Printed and Total Slabs
  (also in the Excel Records sheet, as Start / Stop Slab Number, Slabs Not Printed, Total Number
  of Slabs).
- "Download Excel" (`/api/search/export`) runs the same search with the applied filters and
  writes a detailed workbook: a summary sheet, line-level sheets and a Filters sheet.
- Stock & Pigment Consumption: the running balance is computed over each pigment's whole
  history before filters are applied, so a filtered row still shows the true balance then.
  Formula rows count only for pigments on the stock list (other ingredients, e.g. Resin, are
  not pigments). A Batch/LOC filter shows production transactions only.
- Materials: consumption only; cumulative totals run per material within the results.

## Dashboard (`src/lib/dashboard/queries.ts`)

- Overall Summary (three cards, one row from tablet width up): pigments on the stock list,
  production records, formulas. Remaining stock is shown on Stocks and Consumption.
- Today's Summary (four cards: two per row on tablets, one row on wide screens), by the server
  date and the date entered on the record: new / restocked pigments, production records, pigment
  consumption; formulas by the day they were saved. "New" pigments are those first added to the stock list today, listed apart
  from existing pigments that were restocked today. Material consumption is shown on Stocks and
  Consumption and in Reports.
- Batch Details Report and Pigment Details Search each have "Download PDF" (see PDF reports).

## Low Stock Alerts (`src/lib/stock/alerts.ts`)

- Pigments/colours only. Out of Stock: remaining ≤ 0. Low Stock: a Minimum Stock Level (kg,
  `pigment_stocks.min_stock_kg`) is set and remaining ≤ it. The minimum is edited in the table.

## Reports and Downloads (`src/lib/reports`)

- `/reports?tab=production|consumption|downloads`; range in the URL (`from`, `to`, and `group`
  = daily|weekly|monthly for production). Default range: this month up to today.
- Production Summary: per period — records, distinct batches, cycles, Total Slabs (records
  without slab details are left out and noted), cycles per mixer, cycle changes, pigment and
  material kg; a mixer-wise table; every cycle-change range.
- Consumption & Cost: production-wise pigment and material consumption with totals; each record
  shows its slab range and Total Number of Slabs. Rate and
  Cost columns are placeholders until rates exist.
- Downloads: `GET /api/reports/download?type=formulas|production|stock&period=today|custom|month`
  (+ `from`/`to` or `month=yyyy-mm`). 400 with a message for invalid input, 404 when the period
  has no records. Formulas are included by the day they were saved. Workbooks reuse the sheet writers in `src/lib/search/export.ts`.
  Below the form, "Batch Details Report": search a Batch Number to see its report and export it
  (see Batch Details Report).

## Materials Consumption entries (`src/lib/production/materials.ts`)

- Each mixer records any number of entries per material. Grit and Powder: size (presets or
  "+ Others"), name, colour. Grit sizes: 0.1–0.2, 0.1–0.4, 0.3–0.7, 0.6–1.2, 1.2–2.5, 2.5–4.0,
  4.0–6.0, 6–8, 8–16, 16–30 (0.6–1.2 and 1.2–2.5 replaced the single "0.6–1.2–2.5"; entries
  saved with it keep it and reopen as "+ Others"). Resin: name. Catalyst / Cobalt / Silane: name and percentage; their
  quantity is calculated: percent / 100 × the mixer's total resin (kg), shown in the entry's unit.
  "+ Others" adds custom materials. Names and colours are suggested from earlier records.
- Stored in `production_materials` (`category`, `size`, `item_name`, `color`, `percent`); `name`
  stays the material name, so totals and reports group by it. Consumption only — no stock.

## Batch Details Report (`src/lib/reports/batch.ts`, `batch-sheet.ts`)

- One production record in the plant's "Quartz Plant – Production / Cycle & Material
  Consumption Record" format. `batch-sheet.ts` lays it out as one grid of cells (merges, fills,
  numbers); the screen (`BatchReportView`), the Excel export and the PDF all draw that grid, so
  the three always match.
- Header: the Pacific Surfaces logo, "PACIFIC ENGINEERED SURFACES PVT LTD", the sheet title; Date,
  Slab Name (Production/Design Name), Batch No., Total Cycle Running, Total Mixer Running
  (regular mixers + Roymix), Average (Total Consumption ÷ Total Slab, kg per slab); L O C No,
  Cycle Start / End Date & Time, Start / Stop Slab No, Total Slab (printed + not printed).
- MATERIAL / GRIT / CHEMICAL CONSUMPTION: columns Material Type, Size, Material / Grit Name, M1 …
  M4 (more when more regular mixers ran), Roy, Per Mixer weight (the mixers' sum), Total
  Consumption, Unit (kg), Remark. Fixed rows, always shown: Grit 0.1-0.4, 0.3-0.7, 0.6-1.2,
  1.2-2.5, 2.5-4.0, 4.0-6.0; Glass and Mirror 6~8, 8~16, 16~30; Resin; Powder 400 #; Silane,
  Cobalt, Catalyst (Size = the percentage of resin); Pigment / Colour; Other.
  - Other sizes (0.1–0.2, the old 0.6–1.2–2.5, 325#, custom sizes) get their own rows when used;
    a size used under two names gets a row per name.
  - Grit 6–8 / 8–16 / 16–30 entries are glass or mirror chips: a name containing "mirror" goes to
    the Mirror row, any other to Glass.
  - Pigment / Colour: a row per pigment, kg consumed per mixer (per-cycle quantity × the cycles
    it ran, cycle changes included); Size holds the pigments' total. Other: "+ Others" materials.
  - A mixer that used none of a material is blank (Silane, Cobalt, Catalyst: 0), as on the
    sheet. TOTAL MATERIAL USED sums every column.
- Pigment / Colour mixer-wise: a row per mixer (M 1 … M 4, more when used, Roy when used) with its
  pigments as entered, per cycle ("SW: 12.084 kg + PM 1: 1.325 kg"; cycle ranges when the cycle
  time changed). Then Vein (ROBO, Distributor; "NO VEIN" when blank), Supervisor Signature,
  Approved By.
- Where: Dashboard "Search Batch Number" (`/dashboard?batch=<id>`), Reports → Downloads "Batch
  Details Report" (`/reports?tab=downloads&batch=<id>`), and Searching's Daily Production results
  (`/searching/batch/<id>`, with Back to Search and Print). The option list (`getBatchOptions`)
  has every saved record; a repeated batch number shows its date and S.No.
- Excel: "Export Excel" → `GET /api/batch-report/<id>` (`batch-excel.ts`),
  `batch-report_<batch>_<date>.xlsx`: one sheet, Calibri, the same merges and fills, gridlines
  off, A4 one page wide. Quantities are numbers in kg; Per Mixer weight, Total Consumption, the
  totals, the pigment total and the Average are formulas (results stored).

## PDF reports (`src/lib/pdf`)

- Built in the browser with jsPDF + jspdf-autotable from the same data the screen renders
  (`BatchReport`, `PigmentDetail`) and the same number formatting, so the PDF shows exactly what
  is on screen. The module loads only when "Download PDF" is clicked (`DownloadPdfButton`).
- `document.ts`: shared layout — brand strip, title and "generated" line, info tiles, the screen's
  table styles (grey header, hairline grid), section headings, "Page n of N" footers.
- `batch-report.ts`: the Batch Details Report grid (`batch-sheet.ts`) as one bordered table with
  the logo, A4 portrait (landscape when more than four regular mixers ran); a usual batch fits one
  page, a longer one gets page numbers. A number never wraps: a very large one is set slightly
  smaller. File: `batch-report_<batch>_<date>.pdf`.
- `pigment-detail.ts`: A4 portrait — the Total Current Stock card (red when short) beside the
  latest formula's ingredients, or the "no formula" note. File: `pigment-details_<name>_<today>.pdf`.
- Text: jsPDF's built-in font prints the Windows-1252 set only; `pdfText` swaps anything else for
  the nearest printable character (e.g. "−" → "–", "₂" → "2") so a line never prints garbled.

## Entries tables

- Pigment Packing Details: "Recent Pigment Packing Details" below the form — the latest 10
  production records (production date, then save time, newest first). A row opens the full
  record; the Batch Number opens its Batch Details Report on the Dashboard.
- Formula Creation: "Formula Entries" below the form — every saved formula, newest saved first,
  25 per page (page buttons labelled by entries: 1–25, 26–50, 51–75 …). "Formula Name" above the
  table suggests every saved name as you type (names starting with the text first, then names
  containing it); picking one shows only that name's entries (each time it was saved), paged the
  same way. Page and filter are in the URL (`?page=`, `?formula=`) and are kept by Review, Edit,
  Cancel edit, Update and Delete; a page past the end shows the last page. Saving a new formula
  returns the table to page 1, unfiltered, with the new formula on top.
- Both pages refresh after a successful save, so the tables update immediately.

## Review, Edit and Delete (entries tables)

- The Action column (Edit, Delete) is pinned to the table's right edge (`.sticky-action`), so
  both stay in view while a wide table scrolls sideways, on every screen size.
- Review: read-only overview of every saved field (the same detail view as Searching).
- Edit: `?edit=<id>` reopens the page's form with the record's values; saving calls the same
  save action with the id, which updates that record in place (rows/mixers are replaced) — no
  duplicates. Stock, consumption and reports follow automatically (they are read from records).
- Delete: asks "Do you want to permanently delete this record?". A production record is removed
  with all its rows. A formula's references are re-pointed to the latest other formula of the same
  name (or, if none, the ingredient becomes a plain material and production rows keep the name);
  its stock row is removed only when nothing else uses it.

## Dropdowns (`src/components/ui/SuggestCombobox.tsx`)

- Every searchable dropdown (Pigment/Color Used, materials, Batch/LOC/Design, filters, stock
  names, Dashboard searches) is this one component; plain choices are native `<select>`s.
- The suggestion list is rendered into `<body>` (a React portal) with its position, size,
  z-index and scrolling set inline (`position: fixed` at the field's screen position). So it
  opens directly below its field and nothing around the field can move, clip or cover it: a
  table's scroll box, a mixer section, a dialog, a transformed ancestor, or a stylesheet rule.
- Why: an app that hosts these screens (Pacific ERP scopes them under `.pigment-root`) had
  `.pigment-root .overflow-auto { position: relative }`. The list carried `overflow-auto`, and
  that two-class rule beat Tailwind's one-class `.fixed`, so the list became `relative`: it
  sat in the table, leaving a large blank area with scrollbars, shifted down and right by its
  screen coordinates. An inline style outranks any such rule, and the list is no longer inside
  the table, so it cannot happen again however the global CSS is scoped.
- It follows the field when the page or a container scrolls or the window/phone keyboard
  resizes, opens upwards when there is little room below, stays inside the visible screen
  (at least 260 px wide, never wider than the screen), and hides while the field is scrolled
  out of view. Picking (click, Enter, arrows, Escape) and the A–Z / formulas-first order are
  unchanged.

## Design system (`src/app/globals.css`, `tailwind.config.ts`)

- One look across every page: Pacific teal (`brand`) on cool neutral greys (Tailwind `slate`),
  white cards with soft layered shadows (`shadow-card`, `shadow-raised`, `shadow-brand`).
- Building blocks in `@layer components` (a utility on the same element still wins):
  `field-label`, `field-input` (hover and focus ring, red when invalid, grey when read-only),
  `field-error`, `card`, `card-hover` (KPI cards lift slightly), `empty-state`, `section-title`
  (a short teal bar before each card title), `btn-primary`, `btn-secondary`, `tab-bar` + `tab`
  (the Searching and Reports section tabs; the active one has `aria-current="page"`),
  `sticky-action`. Table headers: small uppercase slate labels on a light band.
- Shell: the sidebar carries the Pacific Surfaces mark on the ERP's dark tile
  (`public/pacific-mark-white.png`, from Pacific ERP's `logo-white.png`) and shows from laptop
  width (`lg`, 1024 px) up; phones and tablets get the top bar with the slide-out menu. Pages
  sit in a centred column up to 1400 px wide.
- `PageHeader`: the section's icon tile, a "Pigment Department" eyebrow, the title and an optional
  line below (the date on the Dashboard). Every page uses it, Pigment Packing included.
- Keyboard focus shows one teal ring everywhere (`:focus-visible`); scroll boxes get thin
  scrollbars. The Batch Details Report sheet keeps its own colours (it mirrors the plant's sheet).
