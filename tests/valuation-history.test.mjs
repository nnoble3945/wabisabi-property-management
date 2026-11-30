import assert from 'node:assert/strict';
import test from 'node:test';
import { buildValuationHistory, valuationChange, valuationPlot } from '../src/lib/valuation-history.mjs';

const item = (id, asOfDate, estimatedValue, sourceName = 'Owner estimate') =>
  ({ ValuationId: id, AsOfDate: asOfDate, EstimatedValue: estimatedValue, SourceName: sourceName });

test('sorts by effective date and calculates the latest and total valuation changes', () => {
  const data = [
    item('middle', '2025-01-01', 500000),
    item('oldest', '2024-01-01', 400000),
    item('newest', '2026-01-01', 550000),
  ];
  const { rows, latestChange, rangeChange } = buildValuationHistory(data);
  assert.deepEqual(rows.map(r => r.ValuationId), ['newest', 'middle', 'oldest']);
  assert.deepEqual(latestChange, { amount: 50000, percent: 10 });
  assert.deepEqual(rangeChange, { amount: 150000, percent: 37.5 });
  assert.deepEqual(rows[1].change, { amount: 100000, percent: 25 });
  assert.equal(rows[2].change, null);
  assert.deepEqual(data.map(r => r.ValuationId), ['middle', 'oldest', 'newest'], 'does not mutate input');
});

test('negative and fractional-dollar changes are calculated to the cent', () => {
  assert.deepEqual(valuationChange(200000, 250000), { amount: -50000, percent: -20 });
  assert.deepEqual(valuationChange(617045.01, 617045), { amount: 0.01, percent: 0 });
  assert.deepEqual(valuationChange(100000, 100000), { amount: 0, percent: 0 });
});

test('no or only one estimate keeps trend comparisons unknown', () => {
  assert.deepEqual(buildValuationHistory([]), { rows: [], latestChange: null, rangeChange: null });
  const one = buildValuationHistory([item('a', '2026-11-29', 675000)]);
  assert.equal(one.latestChange, null);
  assert.equal(one.rangeChange, null);
  assert.equal(one.rows[0].change, null);
  assert.equal(valuationPlot([]), null);
  assert.equal(valuationPlot(one.rows), null);
});

test('same-date rows preserve most-recent-first database order for the table', () => {
  const newestFirst = [
    item('newer-entry', '2026-11-29', 675000),
    item('older-entry', '2026-11-29', 650000),
  ];
  const { rows, latestChange } = buildValuationHistory(newestFirst);
  assert.deepEqual(rows.map(r => r.ValuationId), ['newer-entry', 'older-entry']);
  assert.deepEqual(latestChange, { amount: 25000, percent: 3.85 });
  const plot = valuationPlot(rows);
  assert.equal(plot.sameDayOnly, true);
  assert.equal(plot.points[0].x, 74);
  assert.equal(plot.points[1].x, 736);
});

test('trend chart spaces observations in proportion to effective dates', () => {
  const records = [
    item('new', '2026-01-21', 700000),
    item('middle', '2026-01-11', 650000),
    item('old', '2026-01-01', 600000),
  ];
  const plot = valuationPlot(records);
  assert.deepEqual(plot.points.map(p => p.x), [74, 405, 736]);
  assert.deepEqual(plot.points.map(p => p.y), [176, 100, 24]);
  assert.equal(plot.startDate, '2026-01-01');
  assert.equal(plot.endDate, '2026-01-21');
  assert.equal(plot.sameDayOnly, false);
});

test('equal values produce a horizontal chart line without division by zero', () => {
  const plot = valuationPlot([
    item('later', '2026-05-01', 500000),
    item('earlier', '2026-01-01', 500000),
  ]);
  assert.deepEqual(plot.points.map(p => p.y), [100, 100]);
  assert.equal(plot.lowest, 500000);
  assert.equal(plot.highest, 500000);
});
