# F02.3 — Property Valuation History

## Objective

Expose the dated valuation observations already stored by F02.2 so owners can
understand how their manually recorded property-value estimates have changed.
This feature is a read-only historic view, not automated property appraisal,
property-value sourcing, or a historical equity/mortgage-balance model.

## Implementation

- Add `listValuations` to `src/lib/finances.ts`: selects up to 100 observations
  for the requested property, latest effective date first, then entry order.
- Property detail page loads mortgage records and all displayed valuation records
  together. The newest valuation continues to supply the existing F02.2 equity
  and loan-to-value calculations.
- Render `ValuationHistorySection` below the mortgage/equity panel:
  - Count of recorded estimates.
  - Dollar and percentage change from the previous estimate.
  - Dollar and percentage change since the oldest displayed estimate.
  - Accessible SVG trend chart with dates and recorded values, no external chart dependency.
  - Date, amount, source and change-from-previous history table.
  - Empty / single-value states, mobile layouts, and latest-100 disclosure.
- Keep the existing `Record value estimate` action and POST API unchanged.
  Observations remain **append-only**, as they were in F02.2.
- No SQL schema changes or migration are required: uses
  `dbo.PropertyValuation` and its existing `AsOfDate`, `CreatedAt`, and
  `SourceName` columns.
- No extra browser-accessible endpoint. The read runs server-side inside the
  existing authenticated property-detail page. Existing property authorization
  and POST validation remain in force.

## Calculation rules

- The most recent **as-of date** determines the summary's current estimate.
  A later-entered older observation does not override a more current date.
- When multiple observations have the same as-of date, the latest-created
  observation is shown first (per SQL order). Same-day chart points are shown
  in entry order.
- Change amounts use integer cents to avoid floating-point rounding drift.
  Change percentage = (newer estimate - preceding estimate) / preceding estimate.
- Oldest displayed estimate has no prior comparison. With fewer than two
  observations, comparisons and chart remain unavailable.
- Chart x-axis follows actual observation dates, rather than assuming every
  estimate has a fixed monthly spacing. No interpolated valuations or
  historical equity balances are computed.
- The table is limited to the newest 100 rows. If the limit is reached, the
  summary explicitly says `since oldest shown`, not `since acquisition`.

## Automated verification

```powershell
node --test tests/valuation-history.test.mjs
npm run check
npm run build
```

These tests use synthetic data and do not write to Azure SQL.

## Local acceptance (record results before merging)

- [ ] All three existing property profiles load as before.
- [ ] Existing mortgage details and all five F02.2 summary cards remain correct.
- [ ] A property with no estimates shows a helpful empty state.
- [ ] A property with one estimate shows one row, no misleading trend/percentage.
- [ ] A property with two or more observations shows the chart and dated table.
- [ ] Changes vs the preceding estimate are correct, including reductions.
- [ ] A backdated observation appears in historical order but does not replace
      the latest valuation feeding equity and LTV.
- [ ] Table sources are the stored sources (owner estimate, appraisal, etc.).
- [ ] Chart follows actual date spacing and renders on desktop and mobile.
- [ ] Refresh persists the displayed history; other properties are unaffected.
- [ ] Feature-branch CI passes and manual Azure Dev deployment is verified.

**Important test-data precaution:** Valuations are append-only in this release.
Do not enter fabricated estimates into the operational database for testing;
use actual historical estimates you are willing to retain. For test cases that
require invented values, rely on unit tests or a disposable test property/data
set rather than polluting a real property's history.

## Security / recovery follow-up

US06 (database backup/restore and auditing) remains open. Historical valuations
are stored in Azure SQL, subject to the same recovery and access-control
considerations as F02.2.

## Not included in F02.3

- Zillow/Redfin/other automated value-provider integrations
- Editing/deleting or soft-correcting historic valuation observations
- Automated periodic valuation collection
- Historical mortgage balance, interest, or equity reconstruction
- Portfolio-wide trend analytics, exports, or tax reporting
