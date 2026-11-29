/**
 * Currency is calculated in integer cents to avoid rounding drift.
 * An equity estimate is not available until a property value and every
 * recorded active loan's current balance are present.
 */
const cents = (amount) => Math.round(amount * 100);
const dollars = (amountCents) => amountCents / 100;

/**
 * @param {{
 *   estimatedValue: number | null | undefined,
 *   mortgages: Array<{ currentBalance: number | null, monthlyPITI: number | null, isActive: boolean }>
 * }} input
 */
export function calculateEquity({ estimatedValue, mortgages }) {
  const active = mortgages.filter((m) => m.isActive);
  const missingBalance = active.some((m) =>
    m.currentBalance === null || !Number.isFinite(m.currentBalance) || m.currentBalance < 0,
  );
  const hasValue = typeof estimatedValue === 'number' && Number.isFinite(estimatedValue) && estimatedValue > 0;
  const recordedBalanceCents = active.reduce((sum, m) =>
    sum + (typeof m.currentBalance === 'number' && Number.isFinite(m.currentBalance) && m.currentBalance >= 0
      ? cents(m.currentBalance) : 0), 0);
  const knownPITI = active.filter((m) => typeof m.monthlyPITI === 'number' && Number.isFinite(m.monthlyPITI) && m.monthlyPITI >= 0);
  const totalPITICents = knownPITI.reduce((sum, m) => sum + cents(m.monthlyPITI), 0);
  const valueCents = hasValue ? cents(estimatedValue) : null;
  const estimatedEquityCents = hasValue && active.length > 0 && !missingBalance ? valueCents - recordedBalanceCents : null;
  const ltvPct = hasValue && active.length > 0 && !missingBalance ? Math.round((recordedBalanceCents / valueCents) * 10000) / 100 : null;

  return {
    activeLoanCount: active.length,
    hasIncompleteBalances: missingBalance,
    hasUnrecordedMortgage: active.length === 0,
    currentValue: hasValue ? dollars(valueCents) : null,
    totalRecordedBalance: missingBalance || active.length === 0 ? null : dollars(recordedBalanceCents),
    estimatedEquity: estimatedEquityCents === null ? null : dollars(estimatedEquityCents),
    loanToValuePct: ltvPct,
    monthlyPITI: active.length > 0 && knownPITI.length === active.length ? dollars(totalPITICents) : null,
  };
}
