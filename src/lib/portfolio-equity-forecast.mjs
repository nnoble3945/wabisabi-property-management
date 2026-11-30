/**
 * Estimated equity = modeled market value - modeled outstanding principal.
 *
 * Mortgage assumptions: unchanged fixed APR; level monthly P&I; full payoff
 * at the recorded maturity date; no extra principal, refinance, balloon,
 * escrow or other costs. PITI must NOT be used as a P&I payment.
 * A loan's last recorded balance is the baseline as of the dashboard date,
 * without inventing payments since its balance-as-of date.
 */
const cents = (value) => Math.round(value * 100);
const dollars = (value) => value / 100;

function monthsUntil(today, maturity) {
  const [ty, tm, td] = today.split('-').map(Number);
  const [my, mm, md] = maturity.split('-').map(Number);
  return (my - ty) * 12 + mm - tm + (md > td ? 1 : 0);
}

/**
 * Remaining principal in an assumed fully amortizing fixed-rate loan.
 * @param {number} principal recorded outstanding amount in dollars
 * @param {number} annualRatePercent APR
 * @param {number} monthsRemaining months from today through maturity
 * @param {number} monthsAhead projected number of payments
 */
export function projectedPrincipal(principal, annualRatePercent, monthsRemaining, monthsAhead) {
  if (!Number.isFinite(principal) || principal < 0 ||
      !Number.isFinite(annualRatePercent) || annualRatePercent < 0 ||
      !Number.isInteger(monthsRemaining) || monthsRemaining < 1 ||
      !Number.isInteger(monthsAhead) || monthsAhead < 0) {
    throw new RangeError('Invalid mortgage amortization inputs');
  }
  if (principal === 0 || monthsAhead >= monthsRemaining) return 0;
  const rate = annualRatePercent / 1200;
  if (rate === 0) return dollars(cents(principal * (1 - monthsAhead / monthsRemaining)));
  // Balance calculated using the implied level P&I payment, without escrow.
  const fullFactor = Math.pow(1 + rate, monthsRemaining);
  const elapsedFactor = Math.pow(1 + rate, monthsAhead);
  const remaining = principal * (fullFactor - elapsedFactor) / (fullFactor - 1);
  return dollars(cents(Math.max(0, remaining)));
}

/**
 * @param {Array<{id:string,name:string,value:number|null,activeMortgageCount:number}>} properties
 * @param {Array<{PropertyId:string,CurrentBalance:number|null,BalanceAsOfDate:string|null,InterestRatePct:number|null,MaturityDate:string|null}>} mortgages
 * @param {string} today dashboard date, YYYY-MM-DD
 * @param {number} years forecast horizon
 * @param {number} defaultRate yearly property appreciation percentage
 * @param {Record<string,number>} [overrides] per-property appreciation rates
 */
export function forecastPortfolioEquity(properties, mortgages, today, years, defaultRate, overrides = {}) {
  if (!Number.isInteger(years) || years < 1 || years > 30) throw new RangeError('Invalid forecast horizon');
  if (!Number.isFinite(defaultRate) || defaultRate < -50 || defaultRate > 50) throw new RangeError('Invalid appreciation');
  const eligible = [];
  const excluded = [];
  // A client-side Fast Refresh can briefly render a newer forecast component
  // against an older server-component payload without the mortgages prop.
  // Show an incomplete forecast rather than crashing the entire dashboard.
  const activeMortgages = Array.isArray(mortgages) ? mortgages : [];

  for (const property of properties) {
    const loans = activeMortgages.filter(m => m.PropertyId === property.id);
    let reason = '';
    if (property.value === null || !Number.isFinite(property.value) || property.value <= 0) {
      reason = 'no recorded property value';
    } else if (property.activeMortgageCount === 0) {
      reason = 'no active mortgage/debt status recorded';
    } else if (loans.length !== property.activeMortgageCount) {
      reason = 'active mortgage details unavailable';
    } else {
      for (const loan of loans) {
        if (loan.CurrentBalance === null || !Number.isFinite(loan.CurrentBalance) || loan.CurrentBalance < 0) {
          reason = 'missing current loan balance'; break;
        }
        if (!loan.BalanceAsOfDate || loan.BalanceAsOfDate > today) {
          reason = 'missing or future-dated loan balance'; break;
        }
        if (loan.CurrentBalance === 0) continue;
        if (loan.InterestRatePct === null || !Number.isFinite(loan.InterestRatePct) ||
            loan.InterestRatePct < 0 || loan.InterestRatePct > 100) {
          reason = 'missing or invalid interest rate'; break;
        }
        if (!loan.MaturityDate || monthsUntil(today, loan.MaturityDate) < 1) {
          reason = 'missing or expired loan maturity date'; break;
        }
      }
    }

    if (reason) {
      excluded.push({ id:property.id, name:property.name, reason });
      continue;
    }
    const override = overrides[property.id];
    const appreciationRate = Number.isFinite(override) && override >= -50 && override <= 50
      ? override : defaultRate;
    eligible.push({ property, loans, appreciationRate });
  }

  const series = [];
  for (let year = 0; year <= years; year++) {
    let valueCents = 0;
    let debtCents = 0;
    for (const { property, loans, appreciationRate } of eligible) {
      valueCents += cents(property.value * Math.pow(1 + appreciationRate / 100, year));
      for (const loan of loans) {
        debtCents += cents(loan.CurrentBalance === 0 ? 0 : projectedPrincipal(
          loan.CurrentBalance, loan.InterestRatePct, monthsUntil(today, loan.MaturityDate), year * 12,
        ));
      }
    }
    series.push({
      year,
      value:dollars(valueCents),
      principal:dollars(debtCents),
      equity:dollars(valueCents - debtCents),
    });
  }

  const end = series[years];
  return {
    eligibleCount:eligible.length,
    totalCount:properties.length,
    complete:properties.length > 0 && eligible.length === properties.length,
    excluded,
    series:eligible.length ? series : [],
    equity:eligible.length ? end.equity : null,
    principal:eligible.length ? end.principal : null,
    value:eligible.length ? end.value : null,
    baseEquity:eligible.length ? series[0].equity : null,
  };
}
