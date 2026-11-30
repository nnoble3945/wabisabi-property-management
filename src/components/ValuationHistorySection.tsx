import type { ValuationRecord } from '@/lib/finances';
import { money } from '@/lib/labels.mjs';
import { buildValuationHistory, valuationPlot } from '@/lib/valuation-history.mjs';

const displayDate = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {
    timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric',
  });

function displayChange(change: { amount: number; percent: number } | null) {
  if (!change) return '—';
  const prefix = change.amount > 0 ? '+' : '';
  return prefix + money(change.amount) + ' (' + (change.percent > 0 ? '+' : '') + change.percent.toFixed(2) + '%)';
}

export default function ValuationHistorySection({ valuations }: { valuations: ValuationRecord[] }) {
  const { rows, latestChange, rangeChange } = buildValuationHistory(valuations);
  const plot = valuationPlot(rows);

  return (
    <section className="panel valuation-history-panel">
      <div className="panel-heading">
        <div>
          <h2>Property valuation history</h2>
          <p>Track manually recorded market value estimates over time, including their dates and sources.</p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="valuation-empty">No value estimates recorded yet. Use “Record value estimate” in Mortgages & estimated equity to start a history.</p>
      ) : (
        <>
          <div className="valuation-highlights">
            <div><span>Estimates recorded</span><strong>{rows.length}{rows.length === 100 ? '+' : ''}</strong></div>
            <div><span>Change from previous estimate</span><strong>{displayChange(latestChange)}</strong></div>
            <div><span>Change since oldest shown</span><strong>{displayChange(rangeChange)}</strong></div>
          </div>

          {plot ? (
            <div className="valuation-chart-wrap">
              <svg className="valuation-chart" viewBox="0 0 760 226" role="img"
                aria-label={'Recorded property valuation trend from ' + displayDate(plot.startDate) + ' to ' + displayDate(plot.endDate)}>
                <line className="valuation-chart-grid" x1="74" y1="24" x2="736" y2="24" />
                <line className="valuation-chart-grid" x1="74" y1="100" x2="736" y2="100" />
                <line className="valuation-chart-grid" x1="74" y1="176" x2="736" y2="176" />
                <text className="valuation-chart-label" x="4" y="29">{money(plot.highest)}</text>
                <text className="valuation-chart-label" x="4" y="181">{money(plot.lowest)}</text>
                <polyline className="valuation-chart-line" points={plot.points.map(p => p.x + ',' + p.y).join(' ')} />
                {plot.points.map(point => (
                  <circle className="valuation-chart-dot" key={point.id} cx={point.x} cy={point.y} r="4.5">
                    <title>{displayDate(point.asOfDate) + ': ' + money(point.value) + ' (' + point.sourceName + ')'}</title>
                  </circle>
                ))}
                <text className="valuation-chart-date" x="74" y="209">{displayDate(plot.startDate)}</text>
                <text className="valuation-chart-date" x="736" y="209" textAnchor="end">{displayDate(plot.endDate)}</text>
              </svg>
              <p className="valuation-disclaimer">
                Points reflect recorded estimates, not verified sales or a continuous market index.
                {plot.sameDayOnly ? ' All observations have the same as-of date and are shown in entry order.' : ''}
              </p>
            </div>
          ) : (
            <p className="valuation-disclaimer">Record another dated value estimate to see the trend chart and changes over time.</p>
          )}

          <div className="valuation-history-table-wrap">
            <table className="valuation-history-table">
              <caption>Recorded valuation observations (newest effective date first)</caption>
              <thead>
                <tr><th scope="col">As of</th><th scope="col">Estimated value</th><th scope="col">Source</th><th scope="col">Change from prior</th></tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.ValuationId}>
                    <td>{displayDate(row.AsOfDate)}{index === 0 ? <span className="valuation-latest">Latest</span> : null}</td>
                    <td className="valuation-amount">{money(row.EstimatedValue)}</td>
                    <td>{row.SourceName}</td>
                    <td className="valuation-amount">{displayChange(row.change)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="valuation-disclaimer">
            {rows.length === 100 ? 'Displaying the latest 100 estimates. Changes are calculated only across these records. ' : ''}
            Changes compare consecutive recorded estimates; they do not account for appreciation between unrecorded dates.
            New estimates are appended, and the latest as-of date determines the value used in the equity summary.
          </p>
        </>
      )}
    </section>
  );
}
