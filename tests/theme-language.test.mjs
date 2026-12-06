import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const stylesheet = source('../src/app/globals.css');

function contrastRatio(foreground, background) {
  const luminance = color => {
    const channels = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16) / 255);
    const linear = value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    return channels.reduce((sum, channel, index) => sum + linear(channel) * [0.2126, 0.7152, 0.0722][index], 0);
  };
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('forest green design tokens replace the prior blue primary palette', () => {
  for (const token of ['--navy:#172b22', '--bg:#f5f8f4', '--accent:#2b6548',
    '--accent-hover:#1f4a36', '--accent-soft:#e9f3eb', '--chart-equity:#5b7b36']) {
    assert.ok(stylesheet.includes(token), 'missing theme token: ' + token);
  }
  for (const oldBlue of ['#315bb3', '#3566c2', '#2260a8', '#2362b4', '#223755', '#eef5ff', '#e9f1fb']) {
    assert.ok(!stylesheet.toLowerCase().includes(oldBlue), 'old blue remains: ' + oldBlue);
  }
  assert.ok(!stylesheet.includes('--bg:var(--bg)'), 'CSS variables must not reference themselves');
});

test('primary buttons, focus states, links and charts use consistent green accents', () => {
  assert.match(stylesheet, /\.primary-button \{[^}]*background:var\(--accent\)/);
  assert.match(stylesheet, /\.primary-button:hover \{[^}]*var\(--accent-hover\)/);
  assert.match(stylesheet, /\.valuation-chart-line \{[^}]*stroke:var\(--accent\)/);
  assert.match(stylesheet, /\.portfolio-equity-value-line \{[^}]*stroke:var\(--accent\)/);
  assert.match(stylesheet, /\.portfolio-equity-equity-line \{[^}]*stroke:var\(--chart-equity\)/);
  assert.match(stylesheet, /\.portfolio-equity-debt-line \{[^}]*stroke-dasharray:7 5/);
  assert.match(stylesheet, /\.sidebar-link\.active \{[^}]*background:#2e543f/);
  assert.match(stylesheet, /\.portfolio-finance-table \.portfolio-property-cell a \{[^}]*color:var\(--accent\)/);
});

test('green links and white-on-green buttons meet at least 4.5:1 contrast', () => {
  assert.ok(contrastRatio('#2b6548', '#ffffff') >= 4.5);
  assert.ok(contrastRatio('#ffffff', '#2e543f') >= 4.5);
  assert.ok(contrastRatio('#c2d3c5', '#172b22') >= 4.5);
  assert.ok(contrastRatio('#5b7b36', '#ffffff') >= 4.5);
});

test('status semantics preserve red deletion, amber warnings and distinct task states', () => {
  assert.match(stylesheet, /\.valuation-delete-button \{[^}]*color:#9e302c/);
  assert.match(stylesheet, /\.maintenance-due-overdue \{[^}]*#a33e30/);
  assert.match(stylesheet, /\.maintenance-status\.status-blocked \{[^}]*#8b4927/);
  assert.match(stylesheet, /\.maintenance-status\.status-completed \{/);
  assert.match(stylesheet, /\.notice\.error strong \{ color:#9e302c; \}/);
});

test('one-time language check removes repeated marketing copy but retains calculation guidance', () => {
  const portfolio = source('../src/app/page.tsx');
  const profile = source('../src/app/properties/[id]/page.tsx');
  const maintenance = source('../src/app/maintenance/page.tsx');
  const register = source('../src/components/MaintenanceRegister.tsx');
  const finance = source('../src/components/PortfolioFinancialOverview.tsx');
  assert.match(portfolio, /<h1>Portfolio<\/h1>/);
  assert.match(maintenance, /<h1>Maintenance<\/h1>/);
  assert.ok(!portfolio.includes('One place to track the homes'));
  assert.ok(!profile.includes('Keep this record current as your portfolio evolves.'));
  assert.ok(!maintenance.includes('Track repairs and upkeep for every property'));
  assert.ok(!register.includes('Plan repairs, track progress and keep a record'));
  assert.ok(!portfolio.includes('Secure personal portfolio workspace'));
  assert.match(finance, /Values and loan balances are manually recorded; equity is estimated\./);
  assert.match(finance, /missing mortgages are not treated as zero debt\./);
});
