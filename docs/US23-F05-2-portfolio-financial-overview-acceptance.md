# US23 under F05.2 — Portfolio Financial Overview & Value Forecast

## User-approved scope (2026-11-29)

Provide an aggregated, transparent view of recorded outstanding mortgage principal,
latest estimated property value, and estimated equity across the user's properties.
Use **Option A**: valuation estimates entered and maintained by the owner in the
existing property-value-history feature. Add an appreciation-only forecasting
scenario without automatic external value updates, and keep future mortgage
amortization/equity forecasts as a follow-on feature.

This implementation is linked to Azure Boards **US23, parent F05.2**. Azure
Boards story text was not available through the connected tool; confirm it
still matches the feature scope when reviewing the PR.

## Existing data, no migration

- `dbo.Property`: property identity, type, and acquisition date.
- `dbo.PropertyValuation`: latest effective-dated recorded estimate and source.
- `dbo.Mortgage`: sum of outstanding balances **for active loans only**.
- Server-side `listPortfolioFinances()` performs a single parameter-free,
  read-only SQL query across active properties.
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
  1-, 5-, and 10-year horizons.
- Optional per-property percentage overrides are available in an
  expandable control. Overrides are temporary UI state, not stored.
- `ProjectedValue = LatestRecordedValue * (1 + rate)^years`.
- Sum forecast values across currently included properties with known
  value; disclose missing properties (partial forecast).
- This models **property market value only**. Do **not** predict principal
  paydown or future equity using PITI; PITI includes taxes and insurance.
- Forecast starts from the last recorded estimate as today's baseline,
  which may be stale and is explicitly disclosed in the UI.

## Automated tests

```powershell
node --test tests/portfolio-overview.test.mjs
node --test tests/portfolio-layout.test.mjs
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
- [ ] Selecting 1/3/5% scenarios and 1/5/10 years adjusts projected values.
- [ ] Per-property rate overrides only alter forecast amounts for that
      property; existing valuation history does not change.
- [ ] Forecast does not claim to predict amortization or future equity.
- [ ] Clicking property name navigates to the existing property profile.
- [ ] All prior property and valuation add/edit/delete operations still work.
- [ ] No automated third-party valuation calls or scheduled jobs occur.
- [ ] Azure DevOps/GitHub checks green; manually merge main and run
      the existing manual Dev deploy gate, then smoke test hosted app.

## Deferred follow-ons

- Real mortgage amortization and equity forecasting with P&I and term inputs.
- Explicit property ownership/prospective lifecycle flag.
- Persisting per-property value appreciation assumptions.
- Automated Redfin/Zillow/other licensed estimate ingestion.
- US06 backup/restore and financial modification auditing.

## Functional testing note

The owner reported successful initial local functional testing of US23's
portfolio overview before the card-order and forecast-disclosure UI refinements.
After these changes, rerun the automated checks and perform the targeted layout
and disclosure smoke tests above before merging/deploying.
