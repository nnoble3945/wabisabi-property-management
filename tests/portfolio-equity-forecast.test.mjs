import assert from 'node:assert/strict';
import test from 'node:test';
import { forecastPortfolioEquity, projectedPrincipal } from '../src/lib/portfolio-equity-forecast.mjs';

const property = (id, changes = {}) => ({
  id, name:id, value:100000, activeMortgageCount:1, ...changes,
});
const mortgage = (id, changes = {}) => ({
  PropertyId:id, CurrentBalance:60000, BalanceAsOfDate:'2026-11-20',
  InterestRatePct:0, MaturityDate:'2036-11-29', ...changes,
});

test('zero APR amortizes principal evenly; never treats PITI as principal-and-interest', () => {
  assert.equal(projectedPrincipal(120000, 0, 120, 12), 108000);
  assert.equal(projectedPrincipal(120000, 0, 120, 60), 60000);
  assert.equal(projectedPrincipal(120000, 0, 120, 120), 0);
});

test('fixed-rate mortgage balances decline and clear by the modeled maturity', () => {
  const start=projectedPrincipal(250000, 4, 240, 0);
  const after1=projectedPrincipal(250000, 4, 240, 12);
  const after10=projectedPrincipal(250000, 4, 240, 120);
  assert.equal(start,250000);
  assert.ok(after1 < start && after1 > 0);
  assert.ok(after10 < after1 && after10 > 0);
  assert.equal(projectedPrincipal(250000,4,240,240),0);
  assert.equal(projectedPrincipal(250000,4,240,300),0);
});

test('equity forecast is value minus modeled principal, for every plotted year', () => {
  const forecast=forecastPortfolioEquity(
    [property('home')],[mortgage('home')],'2026-11-29',5,5,
  );
  assert.equal(forecast.complete,true);
  assert.equal(forecast.eligibleCount,1);
  assert.equal(forecast.baseEquity,40000);
  assert.equal(forecast.series.length,6);
  assert.deepEqual(forecast.series[0],{year:0,value:100000,principal:60000,equity:40000});
  assert.deepEqual(forecast.series[1],{year:1,value:105000,principal:54000,equity:51000});
  assert.equal(forecast.series[5].principal,30000);
  assert.equal(forecast.equity,forecast.series[5].equity);
});

test('selected scenario, horizon and per-property overrides update both equity and chart', () => {
  const props=[property('home'),property('rental',{value:200000})];
  const loans=[mortgage('home'),mortgage('rental',{CurrentBalance:100000})];
  const first=forecastPortfolioEquity(props,loans,'2026-11-29',1,1);
  const second=forecastPortfolioEquity(props,loans,'2026-11-29',5,5);
  const override=forecastPortfolioEquity(props,loans,'2026-11-29',1,1,{rental:5});
  assert.equal(first.series.length,2);
  assert.equal(second.series.length,6);
  assert.ok(second.equity > first.equity);
  assert.equal(override.series[1].value-first.series[1].value,8000);
  assert.equal(override.series[1].principal,first.series[1].principal);
  assert.equal(override.equity-first.equity,8000);
});

test('all active mortgages must have required terms; unknown principal is never treated as zero', () => {
  const forecast=forecastPortfolioEquity(
    [property('complete'),property('missing-rate'),property('missing-maturity'),property('unrecorded',{activeMortgageCount:0})],
    [mortgage('complete'),mortgage('missing-rate',{InterestRatePct:null}),mortgage('missing-maturity',{MaturityDate:null})],
    '2026-11-29',1,3,
  );
  assert.equal(forecast.eligibleCount,1);
  assert.equal(forecast.totalCount,4);
  assert.equal(forecast.complete,false);
  assert.deepEqual(forecast.excluded.map(p=>p.id),['missing-rate','missing-maturity','unrecorded']);
  assert.equal(forecast.series[0].value,100000);
});

test('a fully paid-off active loan can have zero principal without rate or maturity', () => {
  const forecast=forecastPortfolioEquity(
    [property('paid-off')],
    [mortgage('paid-off',{CurrentBalance:0,InterestRatePct:null,MaturityDate:null})],
    '2026-11-29',1,3,
  );
  assert.equal(forecast.complete,true);
  assert.equal(forecast.principal,0);
  assert.equal(forecast.equity,103000);
});

test('missing balances, future balance dates and expired loans do not produce equity predictions', () => {
  const props=[property('a'),property('b'),property('c')];
  const loans=[
    mortgage('a',{CurrentBalance:null}),
    mortgage('b',{BalanceAsOfDate:'2026-12-01'}),
    mortgage('c',{MaturityDate:'2025-01-01'}),
  ];
  const forecast=forecastPortfolioEquity(props,loans,'2026-11-29',5,3);
  assert.equal(forecast.equity,null);
  assert.equal(forecast.series.length,0);
  assert.equal(forecast.excluded.length,3);
});

test('multiple active loans are aggregated only when all loan terms are available', () => {
  const f=forecastPortfolioEquity(
    [property('home',{activeMortgageCount:2})],
    [mortgage('home'),mortgage('home',{CurrentBalance:20000,MaturityDate:'2036-11-29'})],
    '2026-11-29',1,3,
  );
  assert.equal(f.series[0].principal,80000);
  assert.equal(f.series[1].principal,72000);
  assert.equal(f.equity,103000-72000);
});

test('invalid amortization inputs and forecast assumptions throw rather than invent results', () => {
  assert.throws(()=>projectedPrincipal(10000,-2,240,12),RangeError);
  assert.throws(()=>projectedPrincipal(10000,3,0,12),RangeError);
  assert.throws(()=>forecastPortfolioEquity([],[],'2026-11-29',0,3),RangeError);
  assert.throws(()=>forecastPortfolioEquity([],[],'2026-11-29',10,99),RangeError);
});


test('missing mortgage feed during client refresh does not crash portfolio dashboard', () => {
  const result = forecastPortfolioEquity(
    [property('home')], undefined, '2026-11-29', 5, 3,
  );
  assert.equal(result.equity, null);
  assert.deepEqual(result.series, []);
  assert.equal(result.eligibleCount, 0);
  assert.equal(result.excluded[0].reason, 'active mortgage details unavailable');
});

test('20-year forecast updates annual chart through year 20 and pays down maturing loans', () => {
  const forecast = forecastPortfolioEquity(
    [property('home')],
    [mortgage('home', { MaturityDate: '2041-11-29' })],
    '2026-11-29', 20, 3,
  );
  assert.equal(forecast.series.length, 21);
  assert.equal(forecast.series[20].year, 20);
  assert.equal(forecast.series[20].principal, 0);
  assert.equal(forecast.equity, forecast.series[20].value);
  assert.ok(forecast.series[20].value > forecast.series[10].value);
});
