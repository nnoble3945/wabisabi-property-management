import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('sidebar and landing page use the exact same wordmark component', () => {
  const sidebar = file('../src/components/Sidebar.tsx');
  const auth = file('../src/components/AuthLandingShell.tsx');
  const mark = file('../src/components/BrandWordmark.tsx');
  for (const source of [sidebar, auth]) {
    assert.match(source, /import BrandWordmark from '@\/components\/BrandWordmark'/);
    assert.match(source, /<BrandWordmark \/>/);
  }
  assert.match(mark, /brand-wordmark">wabi sabi<\/span>/);
  assert.match(mark, /const descriptor = 'PROPERTY MANAGEMENT'/);
  assert.match(mark, /Array\.from\(descriptor/);
  assert.match(mark, /className="brand-descriptor" aria-hidden="true"/);
  assert.match(mark, /className="sr-only">Property management<\/span>/);
});

test('descriptor and wordmark share intrinsic grid width across both contexts', () => {
  const css = file('../src/app/globals.css');
  assert.match(css, /\.brand-lockup \{[^}]*display:inline-grid;[^}]*grid-template-columns:max-content;/);
  assert.match(css, /\.brand-descriptor \{[^}]*width:100%;[^}]*display:flex;[^}]*justify-content:space-between;/);
  assert.match(css, /\.brand \.brand-lockup \{[^}]*--brand-wordmark-size:19px/);
  assert.match(css, /\.auth-brand \.brand-lockup \{[^}]*--brand-wordmark-size:clamp\(30px,3vw,41px\)/);
  assert.match(css, /--brand-wordmark-spacing:\.12em/);
  assert.match(css, /\.brand \.brand-lockup \{ --brand-wordmark-size:15px;/);
  assert.match(css, /\.auth-brand \.brand-lockup \{\s*--brand-wordmark-size:22px;/);
});

test('sign-in heading is smaller and sans serif on desktop and phone', () => {
  const css = file('../src/app/globals.css');
  const heading = css.match(/\.auth-landing h1 \{[^}]*\}/)?.[0] ?? '';
  assert.match(heading, /font-family:Montserrat/);
  assert.match(heading, /font-size:clamp\(29px,2\.85vw,40px\)/);
  assert.doesNotMatch(heading, /Georgia|'Times New Roman'/);
  assert.match(css, /\.auth-landing h1 \{ font-size:clamp\(27px,7\.4vw,36px\)/);
  const login = file('../src/app/signin/page.tsx');
  assert.match(login, /Manage your properties with clarity/);
});
