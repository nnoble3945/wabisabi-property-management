'use client';

import { useState } from 'react';
import Link from 'next/link';
import { money } from '@/lib/labels.mjs';
import { forecastPortfolioValues, summarizePortfolio } from '@/lib/portfolio-overview.mjs';
import { forecastPortfolioEquity } from '@/lib/portfolio-equity-forecast.mjs';
import PortfolioEquityChart from '@/components/PortfolioEquityChart';
import type { PortfolioFinanceRow, PortfolioMortgageForecastRow } from '@/lib/portfolio-financials';

const asMoney = (value: number | null) => value === null ? 'Not recorded' : money(value);
const asDate = (value: string | null) => value
  ? new Date(value + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', year:'numeric', month:'short', day:'numeric' })
  : 'No date';
const scenarios = { conservative:1, base:3, optimistic:5 } as const;
type Scenario = keyof typeof scenarios;

type PropertySummary = ReturnType<typeof summarizePortfolio>['included'][number];

function issuesFor(property: PropertySummary): string[] {
  const issues: string[] = [];
  if (property.value === null) issues.push('Value missing');
  else if (property.valueStale) issues.push('Value over 180 days old');
  if (property.missingMortgageRecord) issues.push('Mortgage/debt status unrecorded');
  else if (property.missingMortgageBalance) issues.push('Active loan balance missing');
  else if (property.balanceStale) issues.push('Loan balance over 90 days old');
  return issues;
}

function Row({ property }: { property: PropertySummary }) {
  const issues = issuesFor(property);
  return (
    <tr>
      <th scope="row" className="portfolio-property-cell">
        <Link href={'/properties/' + property.id}>{property.name}</Link>
        {property.prospective && <span className="portfolio-pending">Prospective</span>}
      </th>
      <td>
        <strong>{asMoney(property.value)}</strong>
        <span className="portfolio-cell-detail">
          {property.valueDate ? 'As of ' + asDate(property.valueDate) : 'No valuation date'}
          {property.valueSource ? ' · ' + property.valueSource : ''}
        </span>
      </td>
      <td>
        <strong>{asMoney(property.debt)}</strong>
        <span className="portfolio-cell-detail">
          {property.activeMortgageCount > 0
            ? property.activeMortgageCount + ' active loan(s)' + (property.balanceDate ? ' · as of ' + asDate(property.balanceDate) : '')
            : 'No active mortgage recorded'}
        </span>
      </td>
      <td><strong>{asMoney(property.equity)}</strong></td>
      <td><strong>{property.ltv === null ? '—' : property.ltv.toFixed(2) + '%'}</strong></td>
      <td>
        {issues.length
          ? <span className="portfolio-issues">{issues.join(' · ')}</span>
          : <span className="portfolio-good">Recorded</span>}
      </td>
    </tr>
  );
}

function PortfolioTable({ properties, caption }: { properties: PropertySummary[]; caption: string }) {
  return (
    <div className="portfolio-finance-table-wrap">
      <table className="portfolio-finance-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Property</th>
            <th scope="col">Estimated value</th>
            <th scope="col">Principal remaining</th>
            <th scope="col">Estimated equity</th>
            <th scope="col">LTV</th>
            <th scope="col">Data status</th>
          </tr>
        </thead>
        <tbody>{properties.map(p => <Row key={p.id} property={p} />)}</tbody>
      </table>
      <div className="portfolio-finance-mobile-list" aria-label={caption}>
        {properties.map(property => {
          const issues = issuesFor(property);
          return (
            <article key={property.id} className="portfolio-finance-mobile-card">
              <div className="portfolio-finance-mobile-heading">
                <h4><Link href={'/properties/' + property.id}>{property.name}</Link></h4>
                {property.prospective && <span className="portfolio-pending">Prospective</span>}
              </div>
              <dl>
                <div><dt>Estimated value</dt><dd>{asMoney(property.value)}</dd></div>
                <div><dt>Principal remaining</dt><dd>{asMoney(property.debt)}</dd></div>
                <div><dt>Estimated equity</dt><dd>{asMoney(property.equity)}</dd></div>
                <div><dt>Loan-to-value</dt><dd>{property.ltv === null ? 'Not recorded' : property.ltv.toFixed(2) + '%'}</dd></div>
              </dl>
              <p className="portfolio-finance-mobile-footnote">
                {property.valueDate ? 'Valuation ' + asDate(property.valueDate) : 'No valuation date'}
                {property.valueSource ? ' · ' + property.valueSource : ''}
              </p>
              <p className="portfolio-finance-mobile-footnote">
                {property.activeMortgageCount > 0
                  ? property.activeMortgageCount + ' active loan(s)' + (property.balanceDate ? ' · balance ' + asDate(property.balanceDate) : '')
                  : 'No active mortgage recorded'}
              </p>
              {issues.length > 0 && <p className="portfolio-issues">{issues.join(' · ')}</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}

export default function PortfolioFinancialOverview({
  rows, mortgages = [], today,
}: { rows: PortfolioFinanceRow[]; mortgages?: PortfolioMortgageForecastRow[]; today: string }) {
  const [scenario, setScenario] = useState<Scenario>('base');
  const [years, setYears] = useState(5);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const portfolio = summarizePortfolio(rows, today);
  const rates: Record<string, number> = {};
  for (const [id, text] of Object.entries(overrides)) {
    if (text.trim() !== '' && Number.isFinite(Number(text))) rates[id] = Number(text);
  }
  const forecast = forecastPortfolioValues(portfolio.included, years, scenarios[scenario], rates);
  const equityForecast = forecastPortfolioEquity(portfolio.included, mortgages, today, years, scenarios[scenario], rates);

  return (
    <section className="panel portfolio-finance-panel" aria-label="Portfolio financial overview">
      <div className="panel-heading">
        <div>
          <h2>Portfolio financial overview</h2>
          <p>Recorded principal, market-value estimates and equity across tracked properties.</p>
        </div>
      </div>

      {portfolio.included.length === 0 ? (
        <p className="portfolio-finance-empty">No acquired properties are available for portfolio totals yet. Properties with future acquisition dates are displayed separately below.</p>
      ) : (
        <>
          <div className="portfolio-total-cards">
            {([
              { label:'Recorded property value', metric:portfolio.totals.value },
              { label:'Principal remaining', metric:portfolio.totals.debt },
              { label:'Estimated equity', metric:portfolio.totals.equity },
            ]).map(item => (
              <div className="portfolio-total-card" key={item.label}>
                <span>{item.label}</span>
                <strong>{asMoney(item.metric.amount)}</strong>
                <small>
                  {item.metric.recorded} of {item.metric.total} properties with sufficient data
                  {!item.metric.complete && item.metric.recorded > 0 ? ' · Partial total' : ''}
                </small>
              </div>
            ))}
          </div>

          {!portfolio.totals.equity.complete && (
            <p className="portfolio-warning" role="status">
              Portfolio totals are incomplete. The amounts shown sum only properties with recorded data;
              missing mortgages are not treated as zero debt. Add outstanding balances or valuations
              to the linked property profiles to complete your financial overview.
            </p>
          )}
          <PortfolioTable properties={portfolio.included} caption="Properties included in portfolio totals" />
        </>
      )}

      {portfolio.prospective.length > 0 && (
        <div className="portfolio-prospective">
          <h3>Prospective properties ({portfolio.prospective.length})</h3>
          <p>
            Excluded from owned-portfolio totals because their recorded acquisition dates are in the future.
            They will be included once the acquisition date is reached. Update the property record if that date changes.
          </p>
          <PortfolioTable properties={portfolio.prospective} caption="Prospective property estimates (excluded from owned totals)" />
        </div>
      )}

      <details className="portfolio-forecast">
        <summary className="portfolio-forecast-summary">Forecast property values</summary>
        <p>
          Project property values using the selected appreciation assumptions, and estimate
          equity using recorded outstanding loan balances, interest rates and maturity dates.
          Mortgage principal is modeled using a standard fully amortizing payment schedule,
          not the recorded PITI amount, which includes taxes and insurance.
        </p>

        <div className="portfolio-forecast-controls">
          <label>
            Appreciation scenario
            <select value={scenario} onChange={event => setScenario(event.target.value as Scenario)}>
              <option value="conservative">Conservative · 1% annually</option>
              <option value="base">Base · 3% annually</option>
              <option value="optimistic">Optimistic · 5% annually</option>
            </select>
          </label>
          <label>
            Years ahead
            <select value={years} onChange={event => setYears(Number(event.target.value))}>
              <option value="1">1 year</option>
              <option value="5">5 years</option>
              <option value="10">10 years</option>
              <option value="20">20 years</option>
            </select>
          </label>
        </div>

        <div className="portfolio-forecast-results">
          <div>
            <span>Recorded baseline value</span>
            <strong>{asMoney(forecast.baseline)}</strong>
          </div>
          <div>
            <span>Projected value in {years} {years === 1 ? 'year' : 'years'}</span>
            <strong>{asMoney(forecast.projected)}</strong>
          </div>
          <div>
            <span>Modeled value change</span>
            <strong>{asMoney(forecast.growth)}</strong>
          </div>
          <div>
            <span>Projected equity in {years} {years === 1 ? 'year' : 'years'}</span>
            <strong>{asMoney(equityForecast.equity)}</strong>
            <small>{equityForecast.eligibleCount} of {equityForecast.totalCount} properties with complete mortgage data</small>
          </div>
        </div>
        {forecast.includedCount > 0 && (
          <p className="portfolio-forecast-footnote">
            Based on {forecast.includedCount} of {forecast.totalCount} included properties
            {!forecast.complete ? ' (partial forecast; missing values excluded)' : ''}.
            Valuation observations can be stale. Scenario assumptions are not market predictions.
          </p>
        )}

        {equityForecast.excluded.length > 0 && (
          <p className="portfolio-forecast-warning" role="status">
            Projected equity excludes {equityForecast.excluded.map(p => p.name + ' (' + p.reason + ')').join('; ')}.
            Add or correct these mortgage details in the property profile to include them.
          </p>
        )}
        {equityForecast.series.length > 0
          ? <PortfolioEquityChart points={equityForecast.series} />
          : <p className="portfolio-forecast-warning" role="status">
              An equity chart requires at least one owned property with a recorded
              value, current loan balance, interest rate and maturity date.
            </p>}

        {forecast.includedCount > 0 && (
          <details className="portfolio-rate-details">
            <summary>Customize annual appreciation by property (optional)</summary>
            <div className="portfolio-rate-grid">
              {forecast.rows.map(p => (
                <label key={p.id}>
                  {p.name} · annual change (%)
                  <input type="number" min="-10" max="20" step="0.1"
                    placeholder={'Default ' + scenarios[scenario] + '%'}
                    value={overrides[p.id] ?? ''}
                    onChange={event => setOverrides(prev => ({ ...prev, [p.id]:event.target.value }))}
                  />
                  <small>Forecast: {money(p.projected)} at {p.rate}%</small>
                </label>
              ))}
            </div>
            <p className="portfolio-forecast-footnote">Custom assumptions are temporary for this viewing session; changing rates does not alter saved property valuations.</p>
          </details>
        )}
      </details>
    </section>
  );
}
