# Add August 2026 data + month-over-month comparison

## What the new file contains
The uploaded `GRAMPANCHAYAT_BBA_08_2026.xlsx` is a single sheet (`GRP_SC_BBA_REP`) for AUG/26, ERO/BODHAN, with 2,067 service rows — the same services as the existing July file (2,071 rows), same measures (load, KWH, KVAH, RMD, PF, bill, arrears, due, charges).

One difference: the August export carries CIRCLE / ERO / MANDAL / GRAM PANCHAYAT but not the Division, Subdivision and Section columns the July file had. Those will be carried across by SC number from the July records so the existing location filter keeps working; any SC number new in August falls back to the Bodhan defaults.

## What gets built

1. **Two-month dataset**
   - Parse August into the same compact JSON shape, stored alongside July (`records-2026-07.json`, `records-2026-08.json`).
   - A month registry exposes both periods; AUG/26 becomes the default active month.

2. **Month selector (global)**
   - A month dropdown next to the location filter, persisted like the other filter choices.
   - Every existing page (Executive, Mandals, GP, Consumers, Power Factor, Max Demand, Load Utilisation, Financial, Risk, Peer Comparison, Water Works, Street Lights, AI Insights, Reports) reads the selected month, so all KPIs, charts, tables and CSV exports reflect it.

3. **Delta everywhere it matters**
   - KPI cards gain a "vs JUL/26" change line (absolute + %), colour-coded by whether the movement is good or bad (dues up = bad, units down = good).
   - Service profile page (`/service/:scno`) gains a July vs August comparison block: units, bill, arrears, due, PF, RMD, with change badges.

4. **New page: Month-on-Month Comparison**
   - District KPI strip: units, billing, arrears, dues, collections gap for both months with deltas.
   - Mandal and Gram Panchayat comparison tables (Jul value, Aug value, change, % change) — sortable, searchable, CSV exportable.
   - Charts: grouped bars for top movers by consumption and by dues; a scatter of Jul vs Aug units so outliers sit off the diagonal.
   - Movement lists: biggest consumption spikes, biggest drops, newly zero-reading meters, services whose arrears jumped, services present in one month only.

5. **AI insights and risk updated for trend**
   - Narrative gains month-on-month findings (e.g. "dues rose X% across N GPs; M services more than doubled consumption").
   - Risk scoring adds a trend component: a sharp month-on-month jump in units or dues raises the service's risk score, and the reason appears in its risk-driver list.

## Technical notes
- Data conversion is done once at build time via a Python parse into JSON; no backend needed.
- `src/lib/data.ts` moves from a single exported `records` array to a month-keyed map plus `useFilters()`-driven selection; `filter-store.tsx` holds the active month and derives `filtered` from it.
- `src/lib/analytics.ts` gains `compare(prevRows, currRows, keyFn)` returning per-key deltas, reused by the KPI deltas, comparison tables and insights.
- New route `src/routes/comparison.tsx` with its own head metadata, linked in the sidebar under Analytics.
