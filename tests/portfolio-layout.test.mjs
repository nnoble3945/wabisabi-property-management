import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Lightweight UI structure checks. Manual testing is still needed to verify
// rendering and the expanded disclosure in a browser.
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('property portfolio is displayed above portfolio financial overview', () => {
  const page = source('../src/app/page.tsx');
  const properties = page.indexOf('className="panel property-panel"');
  const finances = page.indexOf('<PortfolioFinancialOverview rows={finances}');
  assert.ok(properties >= 0, 'property portfolio panel missing');
  assert.ok(finances >= 0, 'financial overview component missing');
  assert.ok(properties < finances, 'property portfolio should precede the financial overview');
});

test('value forecast is collapsed by default with a native accessible disclosure', () => {
  const component = source('../src/components/PortfolioFinancialOverview.tsx');
  assert.match(component, /<details className="portfolio-forecast">/);
  assert.match(component, /<summary className="portfolio-forecast-summary">Forecast property values<\/summary>/);
  assert.doesNotMatch(component, /<details className="portfolio-forecast"\s+open(?:\s|>)/);
  assert.match(component, /<\/details>\s*<\/section>/);
});

test('forecast disclosure and reordered cards have responsive focus styling and spacing', () => {
  const styles = source('../src/app/globals.css');
  assert.match(styles, /\.property-panel\s*\{\s*margin-bottom:/);
  assert.match(styles, /\.portfolio-forecast-summary:focus-visible/);
  assert.match(styles, /\.portfolio-forecast\[open\]/);
});


test('equity card and trend chart respond to the same forecast controls, above custom rates', () => {
  const component = source('../src/components/PortfolioFinancialOverview.tsx');
  const chart = component.indexOf('<PortfolioEquityChart points={equityForecast.series} />');
  const overrides = component.indexOf('<details className="portfolio-rate-details">');
  assert.ok(chart > 0 && overrides > chart, 'equity trend chart must precede custom appreciation controls');
  assert.match(component, /forecastPortfolioEquity\(portfolio\.included, mortgages, today, years, scenarios\[scenario\], rates\)/);
  assert.match(component, /Projected equity in \{years\}/);
  const chartComponent = source('../src/components/PortfolioEquityChart.tsx');
  assert.match(chartComponent, /Mortgage principal/);
  assert.match(chartComponent, /Estimated equity/);
  assert.match(chartComponent, /Property value/);
});

test('20-year option is available alongside the existing forecast horizons', () => {
  const component = source('../src/components/PortfolioFinancialOverview.tsx');
  for (const year of [1, 5, 10, 20]) {
    assert.match(component, new RegExp('<option value="' + year + '">' + year + ' years?</option>'));
  }
});

test('SVG chart title and description use one text child to avoid React hydration mismatch', () => {
  const chart = source('../src/components/PortfolioEquityChart.tsx');
  assert.match(chart, /<title>\{\`Portfolio financial forecast over \$\{maxYear\} years\`\}<\/title>/);
  assert.match(chart, /<desc>\{\`Each line charts[^\n]*\`\}<\/desc>/);
  assert.doesNotMatch(chart, /<title>Portfolio financial forecast over \{maxYear\} years<\/title>/);
});
