'use client';

import { money } from '@/lib/labels.mjs';

type Point = { year: number; value: number; principal: number; equity: number };
type SeriesKey = 'value' | 'principal' | 'equity';

const lines: { key: SeriesKey; label: string; style: string }[] = [
  { key: 'value', label: 'Property value', style: 'portfolio-equity-value-line' },
  { key: 'principal', label: 'Mortgage principal', style: 'portfolio-equity-debt-line' },
  { key: 'equity', label: 'Estimated equity', style: 'portfolio-equity-equity-line' },
];

const compactMoney = (amount: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1,
  }).format(amount);

export default function PortfolioEquityChart({
  points,
}: { points: Point[] }) {
  if (points.length < 2) return null;

  const width = 800;
  const left = 95;
  const right = 774;
  const top = 24;
  const bottom = 210;
  const maxYear = points[points.length - 1].year;
  const amounts = points.flatMap(p => [p.value, p.principal, p.equity]);
  const minValue = Math.min(0, ...amounts);
  const maxValue = Math.max(1, ...amounts);
  const scaleX = (year: number) => left + ((right - left) * year / maxYear);
  const scaleY = (value: number) => bottom - ((value - minValue) / (maxValue - minValue)) * (bottom - top);
  const grid = Array.from({ length: 5 }, (_, i) => minValue + (maxValue - minValue) * i / 4);
  const ticks = [...new Set([0, Math.floor(maxYear / 2), maxYear])];

  return (
    <div className="portfolio-equity-chart-block" role="region" aria-label="Projected portfolio equity chart" tabIndex={0}>
      <h4>Projected portfolio value, principal and equity</h4>
      <div className="portfolio-equity-legend" aria-hidden="true">
        {lines.map(line => (
          <span key={line.key} className={'portfolio-equity-legend-' + line.key}>{line.label}</span>
        ))}
      </div>
      <p className="mobile-chart-hint">Swipe horizontally to explore the chart.</p>
      <svg className="portfolio-equity-chart" viewBox={'0 0 ' + width + ' 264'} role="img"
        aria-label={'Projected portfolio property value, mortgage principal, and equity from today through year ' + maxYear}>
        <title>{`Portfolio financial forecast over ${maxYear} years`}</title>
        <desc>{`Each line charts the total for properties with a valuation and complete mortgage forecast data, under the selected appreciation assumptions. Starting equity: ${money(points[0].equity)}. Final equity: ${money(points[points.length - 1].equity)}.`}</desc>
        {grid.map((amount, index) => (
          <g key={index}>
            <line className="portfolio-equity-grid-line" x1={left} y1={scaleY(amount)} x2={right} y2={scaleY(amount)} />
            <text className="portfolio-equity-axis-label" x={left - 10} y={scaleY(amount) + 4} textAnchor="end">
              {compactMoney(amount)}
            </text>
          </g>
        ))}
        {ticks.map(year => (
          <text key={year} className="portfolio-equity-axis-label" x={scaleX(year)} y={244} textAnchor="middle">
            {year === 0 ? 'Today' : 'Year ' + year}
          </text>
        ))}
        {lines.map(line => (
          <g key={line.key}>
            <polyline className={'portfolio-equity-series ' + line.style}
              points={points.map(p => scaleX(p.year) + ',' + scaleY(p[line.key])).join(' ')} />
            {points.map(p => (
              <circle key={p.year} cx={scaleX(p.year)} cy={scaleY(p[line.key])} r={maxYear > 5 ? 3 : 4}
                className={'portfolio-equity-dot portfolio-equity-dot-' + line.key}>
                <title>{(p.year === 0 ? 'Today' : 'Year ' + p.year) + ' · ' + line.label + ': ' + money(p[line.key])}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      <p className="portfolio-forecast-footnote">
        Estimated amortization assumes unchanged fixed interest rates, level monthly
        principal-and-interest payments, and payoff at the recorded maturity date.
        Extra payments, refinancing, balloon payments, fees and future taxes or insurance are excluded.
      </p>
    </div>
  );
}
