/**
 * Work with manually entered valuation observations. No interpolation, external
 * pricing or historic mortgage-balance estimates are implied.
 *
 * @typedef {{ ValuationId: string, AsOfDate: string, EstimatedValue: number, SourceName: string }} Valuation
 */

const cents = (amount) => Math.round(amount * 100);

/** @param {number} newer @param {number} older */
export function valuationChange(newer, older) {
  const differenceCents = cents(newer) - cents(older);
  return {
    amount: differenceCents / 100,
    percent: Math.round((differenceCents / cents(older)) * 10000) / 100,
  };
}

/** @param {Valuation[]} observations */
export function buildValuationHistory(observations) {
  // Stable sorting preserves DB newest-entry-first ordering for same-date rows.
  const ordered = [...observations].sort((a, b) => b.AsOfDate.localeCompare(a.AsOfDate));
  const rows = ordered.map((valuation, index) => ({
    ...valuation,
    change: ordered[index + 1]
      ? valuationChange(valuation.EstimatedValue, ordered[index + 1].EstimatedValue)
      : null,
  }));

  return {
    rows,
    latestChange: rows[0]?.change ?? null,
    rangeChange: rows.length > 1
      ? valuationChange(rows[0].EstimatedValue, rows[rows.length - 1].EstimatedValue)
      : null,
  };
}

/**
 * Time-spaced coordinates for a read-only, responsive SVG. Chart inputs are
 * trusted DB dates and positive stored values. Same-date-only observations are
 * separated by insertion order (and explained in the chart caption).
 *
 * @param {Valuation[]} newestFirst
 */
export function valuationPlot(newestFirst) {
  if (newestFirst.length < 2) return null;
  const chronological = [...newestFirst].reverse();
  const timeValues = chronological.map(row => Date.parse(row.AsOfDate + 'T00:00:00Z'));
  const values = chronological.map(row => row.EstimatedValue);
  const firstTime = Math.min(...timeValues);
  const lastTime = Math.max(...timeValues);
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const plotLeft = 74;
  const plotRight = 736;
  const plotTop = 24;
  const plotBottom = 176;
  const sameDayOnly = lastTime === firstTime;

  const points = chronological.map((row, index) => ({
    id: row.ValuationId,
    x: sameDayOnly
      ? plotLeft + ((plotRight - plotLeft) * index) / (chronological.length - 1)
      : plotLeft + ((plotRight - plotLeft) * (timeValues[index] - firstTime)) / (lastTime - firstTime),
    y: highest === lowest
      ? (plotTop + plotBottom) / 2
      : plotBottom - ((plotBottom - plotTop) * (row.EstimatedValue - lowest)) / (highest - lowest),
    value: row.EstimatedValue,
    asOfDate: row.AsOfDate,
    sourceName: row.SourceName,
  }));

  return {
    points,
    lowest,
    highest,
    startDate: chronological[0].AsOfDate,
    endDate: chronological[chronological.length - 1].AsOfDate,
    sameDayOnly,
  };
}
