# F02.3 — Property Valuation History

## Objective

Expose the dated valuation observations already stored by F02.2 so owners can
understand how their manually recorded property-value estimates have changed.
This feature is a historical view with a confirmed correction-delete action, not automated property appraisal,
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
  - Per-row **Delete** with the amount, date and source shown in a browser confirmation.
- Keep the existing `Record value estimate` action and POST API unchanged.
  New observations are appended. Erroneous rows can be permanently deleted
  after explicit confirmation.
- No SQL schema changes or migration are required: uses
  `dbo.PropertyValuation` and its existing `AsOfDate`, `CreatedAt`, and
  `SourceName` columns.
- An authenticated `DELETE /api/properties/[id]/valuations/[valuationId]`
  endpoint removes exactly one selected observation **only when both IDs match**
  the same property. Invalid GUIDs return 400; unauthorized requests return 401;
  missing or wrong-property records return 404. SQL stays parameterized.
- Reads continue server-side inside the existing authorized property-detail page.
  The client refreshes the page after a successful deletion; calculations and
  the chart/table use the remaining records. Deleting the latest effective-dated
  estimate promotes the next latest estimate; deleting the last shows no value.

## Calculation rules

- The most recent **as-of date** determines the summary's current estimate.
  A later-entered older observation does not override a more current date.
- When multiple observations have the same as-of date, the latest-created
  observation is shown first (per SQL order). Same-day chart points are shown
  in entry order. If the latest observation is removed, the next most recent
  observation becomes current.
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
node --test tests/valuation-delete-contract.test.mjs
npm run check
npm run build
```

These tests use synthetic data or structural source checks and do not write to Azure SQL. The DELETE endpoint must still be verified manually against a disposable or intentionally erroneous valuation.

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
- [ ] Clicking Delete and **Cancel** in the confirmation preserves that row.
- [ ] Confirming Delete removes only the chosen entry; history, trend and change
      calculations update after page refresh.
- [ ] Deleting the latest estimate changes current property value, equity and
      LTV to use the next latest estimate.
- [ ] Deleting the only estimate leaves an empty history and property value,
      equity and LTV as `Not recorded` (no fabricated zero).
- [ ] Deleting a row belonging to another property or a nonexistent row returns
      404 without changing any values. Invalid GUIDs return 400.
- [ ] Unauthorized DELETE returns 401 and does not change data.
- [ ] Feature-branch CI passes and manual Azure Dev deployment is verified.

**Important test-data precaution:** Deleted valuation observations are
**permanently removed** from `dbo.PropertyValuation` and cannot be undone via
the application. US06 backup/restore/audit testing is still open. Do not test
deletion with valuable historical estimates. Use a disposable test property
or a deliberately erroneous row that you intend to remove.

## Security / recovery follow-up

US06 (database backup/restore and auditing) remains open. Historical valuations
are stored in Azure SQL, subject to the same recovery and access-control
considerations as F02.2.

## Not included in F02.3

- Zillow/Redfin/other automated value-provider integrations
- Editing or soft-correcting historic valuation observations (confirmed deletion is supported)
- Automated periodic valuation collection
- Historical mortgage balance, interest, or equity reconstruction
- Portfolio-wide trend analytics, exports, or tax reporting
