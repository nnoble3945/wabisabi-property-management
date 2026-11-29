# F02.2 — Mortgages & Equity

## Overview

Adds manually maintained loan details and an estimated equity summary to the existing property profile.

**Data sources**:
- `dbo.Mortgage` (existing table extended by migration `sql/002_mortgage_equity.sql`)
- `dbo.PropertyValuation` (existing table; latest estimate reused for equity)

No values are prepopulated from the repository. Enter property-specific information through the authenticated UI after confirming the recovery/privacy controls relevant to those records.

## New fields and behavior

Each property can have multiple mortgage records. For each mortgage, an approved user can record:
- Lender name, original principal, interest rate (%)
- Loan start/maturity dates
- Current outstanding principal balance and the date the balance was recorded
- Combined monthly PITI (principal, interest, taxes, insurance)
- Active/inactive designation

Users may record the **latest estimated market value** using an amount, as-of date and source. The system stores an append-only value observation in `dbo.PropertyValuation`. F02.3 will introduce valuation history and advanced views.

Estimated equity = latest recorded value estimate minus the sum of current balances for all active recorded mortgages. Loan-to-value = sum of balances divided by latest value. If a loan is missing a current balance, the equity figure is suppressed. If no mortgage record exists, equity remains unknown rather than assuming debt-free ownership. Mortgage payment totals are displayed only when every active loan has monthly PITI recorded. Values and loan balances may have different observation dates; calculations are **estimates**.

## Migration — must be applied before deployment

1. Confirm you're connected to `sqldb-wabisabi-pm-dev` in VS Code MSSQL as a database migration-authorized principal. The running App Service managed identity must **not** get DDL permissions.
2. Open `sql/002_mortgage_equity.sql`; review and run it in the correct database. It adds nullable columns and constraints/indexes, leaving existing property/mortgage data intact.
3. Verify that `dbo.Mortgage` has `CurrentBalance`, `BalanceAsOfDate`, `MonthlyPITI`, and `UpdatedAt` columns.
4. Confirm existing property and mortgage row counts are unchanged.
5. Run the migration a second time in a development environment to verify idempotency if desired.
6. The existing `dbo.PropertyValuation` table needs no migration.

**Migration sequencing:** Running the updated application before the migration will cause the finance section of property profiles and mortgage APIs to show errors. Do not merge/deploy the feature until the migration is reviewed and applied in development.

## Automated tests

```powershell
node --test tests/mortgage-schema.test.mjs
node --test tests/equity.test.mjs
npm run check
npm run build
```

These tests use synthetic data only and do not modify Azure SQL.

## Functional acceptance

- [ ] Existing three property profiles still load; no unrelated property data changes.
- [ ] A mortgage can be added to a property and survives refresh.
- [ ] A mortgage's balance, date, PITI, interest rate and other fields can be updated and survive refresh.
- [ ] A second mortgage can be added and both current balances are included in the equity total.
- [ ] Inactive mortgages are excluded from the equity and monthly PITI totals.
- [ ] An estimate can be recorded with date and source; it displays as the latest value.
- [ ] Estimated equity, loan-to-value and monthly payment totals match independent arithmetic.
- [ ] Without a value or required balance, estimated equity displays 'Not recorded' (not zero).
- [ ] Invalid negative balance, impossible dates, and values without required dates are rejected.
- [ ] Unauthorized GET/POST/PATCH attempts return a denial / redirect and cannot modify data.
- [ ] Transient SQL startup connection failures still show useful handling; permanent errors still surface.
- [ ] Latest CI passes on feature branch and manual Azure deployment passes after merge.

## Scope not included

- Automatic bank/mortgage statement integration or amortization schedules
- Principal/interest payment breakdown and escrow reconciliation
- Historic balances, current debt from external services
- Historical charting/source comparison for value estimates (F02.3)
- Tax calculations (E08)
- Explicit mortgage deletion (use inactive status)

## US06 security/recovery dependency

US06 backup/restore and audit testing remains open. Complete/accept those controls before recording sensitive financial details as an operational system of record.
