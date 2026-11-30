/**
 * US23 (F05.2) — property-scoped, manually recorded values and loan balances.
 * A property with NO mortgage record is unknown, not automatically debt-free.
 * Use integer cents when summing recorded balances and valuations.
 */

const validMoney = (value, positive = false) =>
  typeof value === 'number' && Number.isFinite(value) && (positive ? value > 0 : value >= 0);
const cents = value => Math.round(value * 100);
const dollars = amount => amount / 100;

/**
 * @param {Array<{
 * PropertyId:string, Name:string, AcquisitionDate:string|null,
 * EstimatedValue:number|null, ValuationAsOfDate:string|null,
 * ValuationSource:string|null, ActiveMortgageCount:number,
 * MissingBalanceCount:number, TotalBalance:number|null,
 * OldestBalanceDate:string|null }>} rows
 * @param {string} today ISO date
 */
export function summarizePortfolio(rows, today) {
  const properties = rows.map(row => {
    const prospective = Boolean(row.AcquisitionDate && row.AcquisitionDate > today);
    const value = validMoney(row.EstimatedValue, true) ? dollars(cents(row.EstimatedValue)) : null;
    const hasLoans = row.ActiveMortgageCount > 0;
    const debt = hasLoans && row.MissingBalanceCount === 0 && validMoney(row.TotalBalance)
      ? dollars(cents(row.TotalBalance)) : null;
    const equity = value === null || debt === null ? null : dollars(cents(value) - cents(debt));
    const ltv = value === null || debt === null ? null : Math.round((debt / value) * 10000) / 100;
    const valueAge = row.ValuationAsOfDate ? Math.floor(
      (Date.parse(today + 'T00:00:00Z') - Date.parse(row.ValuationAsOfDate + 'T00:00:00Z')) / 86400000
    ) : null;
    const balanceAge = row.OldestBalanceDate ? Math.floor(
      (Date.parse(today + 'T00:00:00Z') - Date.parse(row.OldestBalanceDate + 'T00:00:00Z')) / 86400000
    ) : null;
    return {
      id: row.PropertyId,
      name: row.Name,
      acquisitionDate: row.AcquisitionDate,
      prospective,
      value, valueDate: row.ValuationAsOfDate, valueSource: row.ValuationSource,
      debt, equity, ltv,
      activeMortgageCount: row.ActiveMortgageCount,
      missingMortgageBalance: hasLoans && debt === null,
      missingMortgageRecord: !hasLoans,
      valueStale: valueAge !== null && valueAge > 180,
      balanceStale: balanceAge !== null && balanceAge > 90,
      balanceDate: row.OldestBalanceDate,
    };
  });

  const included = properties.filter(p => !p.prospective);
  const prospective = properties.filter(p => p.prospective);
  const accumulate = (field) => {
    const known = included.filter(p => p[field] !== null);
    return {
      amount: known.length ? dollars(known.reduce((sum,p) => sum + cents(p[field]), 0)) : null,
      recorded: known.length, total: included.length,
      complete: included.length > 0 && known.length === included.length,
    };
  };
  const value = accumulate('value');
  const debt = accumulate('debt');
  const equity = accumulate('equity');

  return { properties, included, prospective, totals: { value, debt, equity } };
}

/**
 * Appreciation-only forecast. This never predicts principal paydown or equity.
 * The last recorded value is treated as today's starting baseline; the estimate
 * may be stale, and that limitation is disclosed by the UI.
 * @param {ReturnType<typeof summarizePortfolio>['included']} included
 * @param {number} years
 * @param {number} defaultRate annual percent, e.g. 3 for 3%
 * @param {Record<string, number>} rateOverrides annual rates by property ID
 */
export function forecastPortfolioValues(included, years, defaultRate, rateOverrides = {}) {
  if (!Number.isInteger(years) || years < 1 || years > 30) throw new RangeError('Invalid forecast horizon');
  if (!Number.isFinite(defaultRate) || defaultRate < -50 || defaultRate > 50) throw new RangeError('Invalid default rate');
  const rows = included.filter(p => p.value !== null).map(p => {
    const override = rateOverrides[p.id];
    const rate = Number.isFinite(override) && override >= -50 && override <= 50 ? override : defaultRate;
    const projected = dollars(Math.round(cents(p.value) * Math.pow(1 + rate / 100, years)));
    return { id:p.id, name:p.name, startingValue:p.value, projected, rate, gain:dollars(cents(projected)-cents(p.value)) };
  });
  const base = rows.reduce((sum,p) => sum + cents(p.startingValue), 0);
  const projected = rows.reduce((sum,p) => sum + cents(p.projected), 0);
  return {
    includedCount:rows.length,
    totalCount:included.length,
    complete: included.length > 0 && rows.length === included.length,
    baseline:rows.length ? dollars(base) : null,
    projected:rows.length ? dollars(projected) : null,
    growth:rows.length ? dollars(projected-base) : null,
    rows,
  };
}
