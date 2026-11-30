# US23 under F05.2 — Portfolio Financial Overview & Value Forecast

## User-approved scope (2026-11-29)

Provide an aggregated, transparent view of recorded outstanding mortgage principal,
latest estimated property value, and estimated equity across the user's properties.
Use **Option A**: valuation estimates entered and maintained by the owner in the
existing property-value-history feature. Add an appreciation-only forecasting
scenario without automatic external value updates. Following functional testing,
the owner requested a projected equity card and chart using the existing
mortgage balance, interest-rate and maturity data.

This implementation is linked to Azure Boards **US23, parent F05.2**. Azure
Boards story text was not available through the connected tool; confirm it
still matches the feature scope when reviewing the PR.

## Existing data, no migration

- `dbo.Property`: property identity, type, and acquisition date.
- `dbo.PropertyValuation`: latest effective-dated recorded estimate and source.
- `dbo.Mortgage`: sum of outstanding balances **for active loans only**.
- Server-side `listPortfolioFinances()` reads current property value and active
  mortgage totals. `listPortfolioMortgageForecasts()` reads individual active
  loan balances, rates, balance-as-of dates and maturity dates. Both are
  read-only queries for active properties.
- Existing app authorization guards the portfolio route. This adds no new
  write endpoints and no external data connectors.

## Financial definitions and missing-data rules

- Property **value**: latest recorded estimate by `AsOfDate`, then
  `CreatedAt` and `ValuationId`; not an appraisal or live estimate.
- **Principal remaining**: sum of the recorded `CurrentBalance` values
  of the property's active mortgages only.
- **Equity**: latest recorded value minus known outstanding active balances.
- **LTV**: outstanding principal / recorded property value.
- If there are no active mortgage records, debt status remains unknown,
  not assumed to be zero. If an active mortgage has a null balance, the
  property's principal and equity are unknown.
- If a valuation is absent, the property's value and equity remain unknown.
- All portfolio cards explicitly show coverage (`X of Y` properties).
  If some properties lack necessary data, the displayed amounts are
  **partial known-value sums** and must not be interpreted as full totals.
  Portfolio equity sums only properties with BOTH known value and debt.
  Calculation uses cents to avoid currency summation drift.
- Valuation over 180 days old or oldest active balance over 90 days old is
  flagged as potentially stale. It is not silently updated or interpolated.

## Prospective acquisitions

Properties with a **future recorded acquisition date** are displayed in
a separate Prospective table and **excluded** from current owned-portfolio
totals and forecasts. They are included when that recorded date arrives.
No explicit lifecycle/status field exists yet; this is a transparent
heuristic. Confirm acquisition dates on property records. Properties with
a missing acquisition date are currently treated as included; revisit
when an explicit Owned/Prospective field is available.

## Dashboard presentation

- Display **Property portfolio** above **Portfolio financial overview** on the home page.
- Inside the financial overview card, **Forecast property values** is a native
  collapsible section, **closed by default**. The user can expand it to view
  the existing scenario controls and results; collapsed state shows its title.
- Maintain keyboard access and visible focus indication on the disclosure.

## Value forecast

- UI has selectable annual appreciation assumptions (1%, 3%, 5%) and
  1-, 5-, 10-, and 20-year horizons.
- Optional per-property percentage overrides are available in an
  expandable control. Overrides are temporary UI state, not stored.
- `ProjectedValue = LatestRecordedValue * (1 + rate)^years`.
- The **fourth forecast card** displays estimated equity at the selected horizon,
  updating alongside all other cards when scenario, years or per-property
  appreciation overrides change.
- The three-line **value / remaining principal / equity** chart shows annual
  points from now through the selected horizon, **above** the expandable
  `Customize annual appreciation by property` controls.
- Estimated remaining principal assumes fully amortizing fixed-rate mortgages,
  constant recorded interest rates and level monthly principal-and-interest
  payments, calculated from the most recent recorded loan balance and remaining
  months to maturity. It does not treat PITI as a principal-and-interest payment.
- No extra payments, refinancing, balloons, loan rate resets, fees, closing costs,
  taxes, insurance, rent or market-model error are projected.
- The last recorded balance is treated as the current baseline, even when its
  balance-as-of date is in the past; existing staleness warnings remain visible.
  **This is an illustrative payoff schedule, not a lender amortization statement.**
- A property's estimated equity is excluded when it has no valuation, no active
  mortgage status, a missing current balance, a future-dated balance, missing
  interest rate or missing/expired maturity date. Every omitted property is
  identified explicitly; projected-equity and chart totals use only the eligible
  subset. Active loans with a recorded zero balance can contribute zero debt
  without requiring a rate/maturity date.
- Prospective properties remain excluded from current totals and forecasts.
- Sum forecast values across currently included properties with known
  value; disclose missing properties (partial forecast).
- The market-value cards forecast appreciation for properties with recorded
  valuations. Projected-equity card and chart also model loan principal using
  rate and maturity, with a clear eligibility count when the subsets differ.
- Forecast starts from the last recorded estimate as today's baseline,
  which may be stale and is explicitly disclosed in the UI.

## Automated tests

```powershell
node --test tests/portfolio-overview.test.mjs
node --test tests/portfolio-layout.test.mjs
node --test tests/portfolio-equity-forecast.test.mjs
npm run check
npm run build
```

No database changes from these tests.

## Manual acceptance (before merge)

- [ ] Property portfolio appears **before** Portfolio financial overview.
- [ ] Forecast property values is **collapsed by default**; clicking its title
      expands and collapses the scenario inputs/results without changing figures.
- [ ] The forecast disclosure is keyboard-operable with visible focus on desktop
      and usable on a narrow/mobile viewport.
- [ ] Primary residence and long-term rental display their latest saved
      values and active-mortgage balances on the main portfolio dashboard.
- [ ] Per-property equity and LTV equal independent calculations.
- [ ] All three aggregate cards match sum of known included properties.
- [ ] If one property has no valuation, no active mortgage, or a missing
      active balance, card coverage shows partial and equity is not invented.
- [ ] Any property with acquisition date later than today appears in the
      Prospective section and is excluded from owned totals.
- [ ] Outdated estimates/balances display the appropriate stale warning.
- [ ] Selecting 1/3/5% scenarios and 1/5/10/20 years adjusts projected values.
- [ ] Fourth forecast card shows projected equity and the same scenario changes
      update value, estimated loan principal and equity year by year.
- [ ] The three-line equity chart shows value, mortgage principal and equity
      and appears below forecast cards but **above** the custom rate disclosure.
- [ ] Projected starting equity equals recorded value minus recorded outstanding
      active mortgage balances when all loan terms are available.
- [ ] Forecast principal decreases for amortizing loans, reaches zero at maturity,
      and does not use PITI as mortgage principal-and-interest.
- [ ] If a property's rate/maturity/balance is absent, it is excluded from
      projected equity with an understandable explanation; never silently shown
      as paid off.
- [ ] Multiple active mortgages on one property are all included in its
      estimated future principal.
- [ ] Per-property rate overrides only alter forecast amounts for that
      property; existing valuation history does not change.
- [ ] Forecast clearly labels its modeled amortization and equity as estimates,
      not a lender payment schedule or guaranteed future market value.
- [ ] Clicking property name navigates to the existing property profile.
- [ ] All prior property and valuation add/edit/delete operations still work.
- [ ] No automated third-party valuation calls or scheduled jobs occur.
- [ ] Azure DevOps/GitHub checks green; manually merge main and run
      the existing manual Dev deploy gate, then smoke test hosted app.

## Deferred follow-ons

- Actual lender repayment schedules, variable rates, extra principal payments,
  refinances and loan-specific P&I inputs for higher-precision projections.
- Explicit property ownership/prospective lifecycle flag.
- Persisting per-property value appreciation assumptions.
- Automated Redfin/Zillow/other licensed estimate ingestion.
- US06 backup/restore and financial modification auditing.

## Runtime robustness regression

During local verification of the projected-equity extension, a Next.js development
runtime overlay showed `Cannot read properties of undefined (reading 'filter')`
when the client component received no `mortgages` prop. The dashboard source
passes it, and this may occur after mixed client/server changes during Fast Refresh.
The forecast now treats a missing mortgage prop as unavailable data, not as
zero outstanding principal. The affected properties are explicitly excluded
with `active mortgage details unavailable`, rather than crashing the page.
The focused regression test in `tests/portfolio-equity-forecast.test.mjs`
covers this case.

Restart `npm run dev` after fetching this fix and confirm that the equity
projection loads with real property mortgage data. Do not consider a missing-data
fallback proof of a successful SQL query. Full `npm run check` and `npm run build`
still require verification.

## Functional testing note

The owner reported successful initial local functional testing of US23's
portfolio overview before the card-order and forecast-disclosure UI refinements.
After these changes, rerun the automated checks and perform the targeted layout
and disclosure smoke tests above before merging/deploying.


## SVG hydration warning correction (pre-merge)

After local business-function testing passed, Next.js displayed a recoverable
hydration mismatch pointing to the chart SVG title in
`PortfolioEquityChart.tsx`. The SVG `<title>` combined literal text with
`{maxYear}`, which React treated as multiple children instead of the single
text child expected by that element. The SVG `<title>` and `<desc>` now each
receive one interpolated string expression. Chart values and financial
calculations are unchanged.

- [ ] Restart local development server and hard-refresh the portfolio page.
- [ ] Expand the forecast and change horizons/scenarios; confirm the chart
      displays without a `title` warning or hydration mismatch.
- [ ] Run full `npm run check` and `npm run build` on the latest commit.
- [ ] Confirm Azure DevOps CI checks pass before merging PR #6.

