import assert from 'node:assert/strict';
import test from 'node:test';
import { forecastPortfolioValues, summarizePortfolio } from '../src/lib/portfolio-overview.mjs';

const property = (id, extra = {}) => ({
  PropertyId:id, Name:id, AcquisitionDate:'2020-01-01',
  EstimatedValue:500000, ValuationAsOfDate:'2026-11-01',
  ValuationSource:'Owner estimate', ActiveMortgageCount:1,
  MissingBalanceCount:0, TotalBalance:200000,
  OldestBalanceDate:'2026-11-01', ...extra,
});

test('aggregates known principal, values and equity while excluding future acquisitions', () => {
  const data = [
    property('home', { EstimatedValue:617045, TotalBalance:263588.95 }),
    property('rental', { EstimatedValue:426000, TotalBalance:206633.12 }),
    property('cabin', { AcquisitionDate:'2026-12-15', EstimatedValue:675000, TotalBalance:540000 }),
  ];
  const { included, prospective, totals } = summarizePortfolio(data,'2026-11-29');
  assert.deepEqual(included.map(p=>p.id), ['home','rental']);
  assert.deepEqual(prospective.map(p=>p.id), ['cabin']);
  assert.equal(totals.value.amount, 1043045);
  assert.equal(totals.debt.amount, 470222.07);
  assert.equal(totals.equity.amount, 572822.93);
  assert.equal(totals.value.complete, true);
  assert.equal(totals.debt.complete, true);
  assert.equal(totals.equity.complete, true);
  assert.equal(included[0].ltv, 42.72);
});

test('does not count missing debt as zero or offer invented portfolio total equity', () => {
  const { included, totals } = summarizePortfolio([
    property('known'),
    property('no-mortgage', { ActiveMortgageCount:0, TotalBalance:null, OldestBalanceDate:null }),
    property('no-balance', { ActiveMortgageCount:2, MissingBalanceCount:1, TotalBalance:200000 }),
  ], '2026-11-29');
  assert.equal(included[1].debt,null);
  assert.equal(included[1].equity,null);
  assert.equal(included[1].missingMortgageRecord,true);
  assert.equal(included[2].debt,null);
  assert.equal(included[2].missingMortgageBalance,true);
  assert.equal(totals.value.amount,1500000);
  assert.equal(totals.debt.amount,200000);
  assert.equal(totals.equity.amount,300000);
  assert.equal(totals.debt.recorded,1);
  assert.equal(totals.equity.recorded,1);
  assert.equal(totals.debt.complete,false);
  assert.equal(totals.equity.complete,false);
});

test('missing valuations and empty portfolio display unknown, not a dollar-zero metric', () => {
  const noProperties=summarizePortfolio([], '2026-11-29');
  assert.equal(noProperties.totals.value.amount,null);
  assert.equal(noProperties.totals.debt.amount,null);
  const { included,totals }=summarizePortfolio([
    property('missing-value',{ EstimatedValue:null, ValuationAsOfDate:null }),
  ],'2026-11-29');
  assert.equal(included[0].equity,null);
  assert.equal(totals.value.amount,null);
  assert.equal(totals.equity.amount,null);
  assert.equal(totals.debt.amount,200000);
});

test('zero principal is known debt-free only when an active zero-balance loan is recorded', () => {
  const { included,totals } = summarizePortfolio([
    property('paid-off', { ActiveMortgageCount:1, TotalBalance:0 }),
  ],'2026-11-29');
  assert.equal(included[0].debt,0);
  assert.equal(included[0].equity,500000);
  assert.equal(included[0].ltv,0);
  assert.equal(totals.debt.amount,0);
});

test('identifies stale observations and dates without changing amounts', () => {
  const { included }=summarizePortfolio([
    property('stale',{ ValuationAsOfDate:'2025-10-01', OldestBalanceDate:'2026-01-01' }),
    property('fresh',{ ValuationAsOfDate:'2026-11-20', OldestBalanceDate:'2026-11-20' }),
  ], '2026-11-29');
  assert.equal(included[0].valueStale,true);
  assert.equal(included[0].balanceStale,true);
  assert.equal(included[1].valueStale,false);
  assert.equal(included[1].balanceStale,false);
});

test('forecast compounds recorded value only, without assuming future loan balances', () => {
  const { included }=summarizePortfolio([
    property('home',{ EstimatedValue:100000, TotalBalance:50000 }),
    property('rental',{ EstimatedValue:200000, TotalBalance:120000 }),
  ], '2026-11-29');
  const f=forecastPortfolioValues(included,5,3);
  const expected=Math.round(10000000 * 1.03**5)/100 + Math.round(20000000 * 1.03**5)/100;
  assert.equal(f.projected,Math.round(expected * 100)/100);
  assert.equal(f.baseline,300000);
  assert.equal(f.growth,Math.round((f.projected-300000)*100)/100);
  assert.equal(f.complete,true);
  assert.equal('projectedEquity' in f,false);
});

test('per-property rate overrides change only the chosen property', () => {
  const { included }=summarizePortfolio([
    property('a',{ EstimatedValue:100000 }),
    property('b',{ EstimatedValue:100000 }),
  ],'2026-11-29');
  const f=forecastPortfolioValues(included,1,3,{ b:5 });
  assert.deepEqual(f.rows.map(p=>p.projected),[103000,105000]);
  assert.equal(f.projected,208000);
  assert.equal(f.growth,8000);
  const loss=forecastPortfolioValues(included,1,-5);
  assert.equal(loss.projected,190000);
});

test('forecast does not silently fill missing valuations, and validates horizon', () => {
  const { included }=summarizePortfolio([
    property('known',{ EstimatedValue:100000 }),
    property('missing',{ EstimatedValue:null }),
  ],'2026-11-29');
  const f=forecastPortfolioValues(included,5,3);
  assert.equal(f.includedCount,1);
  assert.equal(f.totalCount,2);
  assert.equal(f.complete,false);
  assert.throws(()=>forecastPortfolioValues(included,0,3),RangeError);
  assert.throws(()=>forecastPortfolioValues(included,5,99),RangeError);
});
