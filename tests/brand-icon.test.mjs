import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Douglas fir favicon uses WabiSabi forest-green colors and vector artwork', () => {
  const svg = file('../src/app/icon.svg');
  assert.match(svg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 64 64">/);
  assert.match(svg, /<title>WabiSabi Douglas fir<\/title>/);
  assert.match(svg, /fill="#172b22"/);
  assert.match(svg, /fill="#f4f8f3"/);
  assert.match(svg, /<path /);
});

test('sidebar uses the favicon asset rather than the previous N monogram', () => {
  const sidebar = file('../src/components/Sidebar.tsx');
  assert.match(sidebar, /import Image from 'next\/image'/);
  assert.match(sidebar, /<Image className="brand-symbol" src="\/icon\.svg" width=\{38\} height=\{38\} alt="" unoptimized \/>/);
  assert.doesNotMatch(sidebar, /brand-symbol" aria-hidden="true">N<\/div>/);
});

test('brand mark remains sized correctly on desktop and small screens', () => {
  const css = file('../src/app/globals.css');
  assert.match(css, /\.brand-symbol \{ width:38px; height:38px;[^}]*object-fit:cover/);
  assert.match(css, /\.brand-symbol \{ width:33px; height:33px; \}/);
});
