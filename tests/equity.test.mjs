import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateEquity } from '../src/lib/equity.mjs';

test('calculates estimated equity and LTV from known active mortgage balances', () => {
  const result = calculateEquity({
    estimatedValue: 500000,
    mortgages: [{ isActive: true, currentBalance: 200000, monthlyPITI: 1800 }],
  });
  assert.equal(result.estimatedEquity, 300000);
  assert.equal(result.totalRecordedBalance, 200000);
  assert.equal(result.loanToValuePct, 40);
  assert.equal(result.monthlyPITI, 1800);
});

test('aggregates two active loans without including inactive mortgages', () => {
  const result = calculateEquity({
    estimatedValue: 800000,
    mortgages: [
      { isActive: true, currentBalance: 250000.01, monthlyPITI: 1900.25 },
      { isActive: true, currentBalance: 50000.02, monthlyPITI: 250.35 },
      { isActive: false, currentBalance: 100000, monthlyPITI: 300 },
    ],
  });
  assert.equal(result.totalRecordedBalance, 300000.03);
  assert.equal(result.estimatedEquity, 499999.97);
  assert.equal(result.monthlyPITI, 2150.6);
});

test('does not invent equity if valuation or a loan balance is missing', () => {
  assert.equal(calculateEquity({
    estimatedValue: null,
    mortgages: [{ isActive: true, currentBalance: 10, monthlyPITI: 20 }],
  }).estimatedEquity, null);
  const result = calculateEquity({
    estimatedValue: 200000,
    mortgages: [{ isActive: true, currentBalance: null, monthlyPITI: null }],
  });
  assert.equal(result.estimatedEquity, null);
  assert.equal(result.totalRecordedBalance, null);
  assert.equal(result.loanToValuePct, null);
  assert.equal(result.hasIncompleteBalances, true);
});

test('supports zero balance, negative equity and zero mortgage PITI', () => {
  const zero = calculateEquity({
    estimatedValue: 100000,
    mortgages: [{ isActive: true, currentBalance: 0, monthlyPITI: 0 }],
  });
  assert.equal(zero.estimatedEquity, 100000);
  assert.equal(zero.loanToValuePct, 0);
  const underwater = calculateEquity({
    estimatedValue: 100000,
    mortgages: [{ isActive: true, currentBalance: 120000, monthlyPITI: 500 }],
  });
  assert.equal(underwater.estimatedEquity, -20000);
  assert.equal(underwater.loanToValuePct, 120);
});

test('unrecorded loan details are explicitly flagged', () => {
  const result = calculateEquity({ estimatedValue: 100000, mortgages: [] });
  assert.equal(result.hasUnrecordedMortgage, true);
  assert.equal(result.estimatedEquity, null);
  assert.equal(result.totalRecordedBalance, null);
  assert.equal(result.loanToValuePct, null);
});
