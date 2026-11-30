# F02.3 — Property Valuation History

## Objective

Expose the dated valuation observations already stored by F02.2 so owners can
understand how their manually recorded property-value estimates have changed.
This feature is a historical view with Edit and confirmed Delete actions, not automated property appraisal,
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
  - Per-row **Edit** with a prefilled value, as-of date, source, Save Changes and Cancel.
  - Per-row **Delete** with the amount, date and source shown in a browser confirmation.
- Keep the existing `Record value estimate` action and POST API unchanged.
  New observations are appended. Mistakes can be corrected **in place** via PATCH
  without creating a new entry, or permanently deleted after explicit confirmation.
- No SQL schema changes or migration are required: uses
  `dbo.PropertyValuation` and its existing `AsOfDate`, `CreatedAt`, and
  `SourceName` columns.
- An authenticated `DELETE /api/properties/[id]/valuations/[valuationId]`
  endpoint removes exactly one selected observation **only when both IDs match**
  the same property. Invalid GUIDs return 400; unauthorized requests return 401;
  missing or wrong-property records return 404. SQL stays parameterized.
- An authenticated `PATCH /api/properties/[id]/valuations/[valuationId]`
  endpoint uses the existing strict `valuationInputSchema` and updates the
  specified row's `EstimatedValue`, `AsOfDate`, and `SourceName` in place.
  The query is parameterized and property-scoped; the valuation ID and
  `CreatedAt` do not change. Invalid input/IDs return 400, unauthorized
  requests return 401, and missing or wrong-property rows return 404.
- Reads continue server-side inside the existing authorized property-detail page.
  The client refreshes the page after a successful edit or deletion; the equity
  summary, LTV, chart, change calculations and history use the updated records.
  Changing a valuation's date can change which estimate is current. Deleting the
  latest effective-dated estimate promotes the next latest; deleting the last
  leaves property value unknown.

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
node --test tests/valuation-edit-contract.test.mjs
npm run check
npm run build
```

These tests use synthetic data or structural source checks and do not write to Azure SQL. The PATCH and DELETE endpoints must still be verified manually using a disposable or intentionally erroneous valuation.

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
- [ ] Clicking **Edit** prefills the selected row's value, date and source.
- [ ] Clicking **Cancel** after making unsaved edits leaves the record unchanged.
- [ ] **Save changes** updates the existing valuation in place (no duplicate
      history entry), and values persist after manual page refresh.
- [ ] Editing the latest value updates property value, equity, LTV, chart and
      change calculations; changing its as-of date reorders history correctly.
- [ ] The edit form rejects invalid zero/negative values, invalid dates and
      blank sources. The PATCH endpoint returns 400 for invalid inputs and
      identifiers, 401 for unauthorized requests, and 404 for missing or
      wrong-property valuation IDs.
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

**Important test-data precaution:** Edits overwrite prior values in place,
with no in-app version history; deleted valuation observations are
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
- Valuation correction audit trails, version history or undo (Edit and confirmed Delete are supported)
- Automated periodic valuation collection
- Historical mortgage balance, interest, or equity reconstruction
- Portfolio-wide trend analytics, exports, or tax reporting
