import assert from 'node:assert/strict';
import test from 'node:test';
import { mortgageInputSchema, valuationInputSchema } from '../src/lib/schemas.ts';

const valid = {
  lenderName: 'Example Bank',
  originalPrincipal: 400000,
  interestRatePct: 6.375,
  startDate: '2024-01-15',
  maturityDate: '2054-01-15',
  currentBalance: 365000.22,
  balanceAsOfDate: '2026-11-29',
  monthlyPITI: 2800.5,
  isActive: true,
};

test('accepts valid mortgage records and multiple rate decimals', () => {
  const parsed = mortgageInputSchema.safeParse(valid);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.interestRatePct, 6.375);
});

test('allows optional loan fields to be blank or zero', () => {
  assert.equal(mortgageInputSchema.safeParse({
    ...valid,
    lenderName: null,
    originalPrincipal: null,
    interestRatePct: null,
    startDate: null,
    maturityDate: null,
    currentBalance: 0,
    balanceAsOfDate: '2026-11-29',
    monthlyPITI: 0,
  }).success, true);
});

test('rejects undated balances and dates without balances', () => {
  assert.equal(mortgageInputSchema.safeParse({ ...valid, balanceAsOfDate: null }).success, false);
  assert.equal(mortgageInputSchema.safeParse({ ...valid, currentBalance: null }).success, false);
  assert.equal(mortgageInputSchema.safeParse({ ...valid, currentBalance: null, balanceAsOfDate: null }).success, true);
});

test('rejects invalid mortgage dates, rates, negative values and unknown fields', () => {
  for (const invalid of [
    { ...valid, currentBalance: -1 },
    { ...valid, monthlyPITI: -0.01 },
    { ...valid, originalPrincipal: -100 },
    { ...valid, interestRatePct: 100.001 },
    { ...valid, startDate: '2026-02-30' },
    { ...valid, maturityDate: '2020-01-01' },
    { ...valid, hidden: 'unapproved' },
  ]) {
    assert.equal(mortgageInputSchema.safeParse(invalid).success, false);
  }
});

test('accepts owner estimate with a date and source', () => {
  assert.equal(valuationInputSchema.safeParse({
    estimatedValue: 500000,
    asOfDate: '2026-11-29',
    sourceName: 'Owner estimate',
  }).success, true);
});

test('rejects malformed property valuation inputs', () => {
  for (const invalid of [
    { estimatedValue: 0, asOfDate: '2026-11-29', sourceName: 'Owner estimate' },
    { estimatedValue: -5, asOfDate: '2026-11-29', sourceName: 'Owner estimate' },
    { estimatedValue: 200000, asOfDate: '2026-02-30', sourceName: 'Owner estimate' },
    { estimatedValue: 200000, asOfDate: '2026-11-29', sourceName: '' },
  ]) {
    assert.equal(valuationInputSchema.safeParse(invalid).success, false);
  }
});
