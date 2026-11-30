import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('mobile sidebar exposes a menu with explicit expanded state and closes on navigation or Escape', () => {
  const sidebar = source('../src/components/Sidebar.tsx');
  assert.match(sidebar, /'use client'/);
  assert.match(sidebar, /aria-controls="app-navigation"/);
  assert.match(sidebar, /aria-expanded=\{menuOpen\}/);
  assert.match(sidebar, /aria-label=\{menuOpen \? 'Close navigation menu' : 'Open navigation menu'\}/);
  assert.match(sidebar, /onClick=\{\(\) => setMenuOpen\(!menuOpen\)\}/);
  assert.match(sidebar, /event\.key === 'Escape'/);
  assert.match(sidebar, /menuButton\.current\?\.focus\(\)/);
  assert.match(sidebar, /onClick=\{closeMenu\}/);
  assert.match(sidebar, /aria-current=\{pathname === '\/' \? 'page' : undefined\}/);
});

test('navigation remains visible on desktop and opens on small displays', () => {
  const css = source('../src/app/globals.css');
  assert.match(css, /\.sidebar-mobile-toggle \{ display:none;/);
  assert.match(css, /@media \(max-width:850px\)/);
  assert.match(css, /\.sidebar nav\.sidebar-nav \{ display:none; \}/);
  assert.match(css, /\.sidebar nav\.sidebar-nav\.is-open \{ display:flex;/);
  assert.match(css, /\.sidebar-mobile-toggle \{ display:inline-flex;/);
  assert.match(css, /min-height:44px/);
});

test('both authenticated pages expose a skip-link destination', () => {
  const sidebar = source('../src/components/Sidebar.tsx');
  const home = source('../src/app/page.tsx');
  const detail = source('../src/app/properties/[id]/page.tsx');
  assert.match(sidebar, /href="#main-content">Skip to main content/);
  assert.match(home, /<main id="main-content" className="content">/);
  assert.match(detail, /<main id="main-content" className="content">/);
});

test('financial table has a readable phone card presentation without dropping data statuses', () => {
  const component = source('../src/components/PortfolioFinancialOverview.tsx');
  assert.match(component, /className="portfolio-finance-mobile-list"/);
  assert.match(component, /className="portfolio-finance-mobile-card"/);
  assert.match(component, /<dt>Estimated value<\/dt>/);
  assert.match(component, /<dt>Principal remaining<\/dt>/);
  assert.match(component, /<dt>Estimated equity<\/dt>/);
  assert.match(component, /<dt>Loan-to-value<\/dt>/);
  assert.match(component, /issuesFor\(property\)/);
  const css = source('../src/app/globals.css');
  assert.match(css, /\.portfolio-finance-table \{ display:none; \}/);
  assert.match(css, /\.portfolio-finance-mobile-list \{ display:grid;/);
});

test('valuation mobile cards preserve shared edit and confirm-delete behavior', () => {
  const history = source('../src/components/ValuationHistorySection.tsx');
  const editor = source('../src/components/ValuationEditRow.tsx');
  assert.match(history, /className="valuation-mobile-list"/);
  assert.match(history, /className="valuation-mobile-card"/);
  assert.match(history, /<ValuationEditForm/);
  assert.match(history, /onClick=\{\(\) => void removeValuation\(row\)\}/);
  assert.match(editor, /export function ValuationEditForm/);
  assert.match(editor, /export default function ValuationEditRow/);
  assert.match(editor, /<ValuationEditForm \{\.\.\.props\} \/>/);
  assert.match(editor, /method: 'PATCH'/);
  const css = source('../src/app/globals.css');
  assert.match(css, /\.valuation-history-table \{ display:none; \}/);
  assert.match(css, /\.valuation-mobile-list \{ display:grid;/);
});

test('forms and chart containers adapt for touch and narrow screens', () => {
  const css = source('../src/app/globals.css');
  assert.match(css, /\.form-grid input,\.form-grid select,\.valuation-edit-fields input[^\n]*font-size:16px;/);
  assert.match(css, /\.primary-button,\.text-button,\.valuation-delete-button,\.valuation-edit-button \{ min-height:44px;/);
  assert.match(css, /\.valuation-chart \{ min-width:520px; \}/);
  assert.match(css, /\.portfolio-equity-chart \{ min-width:560px; \}/);
  assert.match(css, /\.portfolio-forecast-results \{ grid-template-columns:minmax\(0,1fr\); \}/);
});


test('chart regions are keyboard-focusable and show swipe guidance on mobile', () => {
  const valuation = source('../src/components/ValuationHistorySection.tsx');
  const equity = source('../src/components/PortfolioEquityChart.tsx');
  for (const chart of [valuation, equity]) {
    assert.match(chart, /role="region" aria-label="[^"]+chart" tabIndex=\{0\}/);
    assert.match(chart, /className="mobile-chart-hint">Swipe horizontally to explore the chart/);
  }
  const css = source('../src/app/globals.css');
  assert.match(css, /\.mobile-chart-hint \{ display:none; \}/);
  assert.match(css, /\.mobile-chart-hint \{ display:block;/);
});


test('desktop sidebar remains fixed in view without its own scroll while page content scrolls', () => {
  const css = source('../src/app/globals.css');
  assert.match(css, /@media \(min-width:851px\) \{\s*\.sidebar \{/);
  assert.match(css, /\.sidebar \{\s*position:sticky;\s*top:0;\s*align-self:flex-start;\s*height:100vh;\s*height:100dvh;\s*overflow:hidden;/);
  assert.match(css, /@media \(max-width:850px\) \{\s*\.sidebar \{ position:relative; z-index:10; height:auto; max-height:none; overflow:visible; align-self:stretch; \}/);
  assert.doesNotMatch(css, /\.sidebar \{[^}]*overflow-y:auto/);
});
