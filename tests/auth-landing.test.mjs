import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('sign-in uses shared Douglas fir and forest landing layout', () => {
  const signin = source('../src/app/signin/page.tsx');
  const shell = source('../src/components/AuthLandingShell.tsx');
  const fir = source('../public/fir-mark.svg');
  assert.match(signin, /<AuthLandingShell>/);
  assert.match(signin, /<AuthProviderLinks \/>/);
  assert.match(signin, /Manage your properties with clarity/);
  assert.match(shell, /src="\/fir-mark\.svg"/);
  assert.match(shell, /alt=""/);
  assert.match(shell, /<BrandWordmark \/>/);
  const wordmark = source('../src/components/BrandWordmark.tsx');
  assert.match(wordmark, /brand-wordmark">wabi sabi<\/span>/);
  assert.match(wordmark, /const descriptor = 'PROPERTY MANAGEMENT'/);
  assert.match(fir, /<svg /);
  assert.doesNotMatch(signin, /Track your properties and maintenance/);
});

test('provider actions retain live Azure Easy Auth links', () => {
  const shell = source('../src/components/AuthLandingShell.tsx');
  assert.match(shell, /href="\/\.auth\/login\/aad\?post_login_redirect_uri=\//);
  assert.match(shell, /href="\/\.auth\/login\/google\?post_login_redirect_uri=\//);
  assert.match(shell, /Continue with Microsoft/);
  assert.match(shell, /Continue with Google/);
});

test('request access is an explanatory action, not an automatic invitation', () => {
  const signin = source('../src/app/signin/page.tsx');
  const request = source('../src/app/request-access/page.tsx');
  assert.match(signin, /href="\/request-access">Request access/);
  assert.match(request, /getSessionIdentity/);
  assert.match(request, /This does not send an invitation/);
  assert.match(request, /identity\.subject/);
});

test('unsigned users reach sign-in while unapproved identities remain unauthorized', () => {
  for (const path of ['../src/app/page.tsx', '../src/app/maintenance/page.tsx',
    '../src/app/properties/[id]/page.tsx']) {
    const page = source(path);
    assert.match(page, /getSessionIdentity\(\)\) \? '\/unauthorized' : '\/signin'/);
  }
  const denied = source('../src/app/unauthorized/page.tsx');
  assert.match(denied, /Workspace access required/);
  assert.match(denied, /View your identity code/);
});

test('forest login CSS is scoped, responsive and keyboard accessible', () => {
  const css = source('../src/app/globals.css');
  assert.match(css, /\.auth-landing \{/);
  assert.match(css, /url\('\/images\/wabisabi-forest\.webp'\)/);
  assert.match(css, /\.auth-glass \{/);
  assert.match(css, /font-family:Montserrat,'Avenir Next','Century Gothic','Segoe UI',sans-serif/);
  assert.match(css, /--brand-wordmark-spacing:\.12em/);
  assert.match(css, /\.brand-descriptor \{[^}]*display:flex;[^}]*justify-content:space-between;/);
  assert.match(css, /\.auth-landing h1 \{[^}]*font-family:Montserrat/);
  assert.match(css, /grid-template-columns:max-content/);
  assert.match(css, /backdrop-filter:blur\(18px\)/);
  assert.match(css, /\.auth-provider:focus-visible/);
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
});
