import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Structural regression checks: these do not replace authenticated API/SQL
// integration testing against a disposable property in development.
const contents = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('valuation deletion is parameterized and requires both property and row identifiers', () => {
  const service = contents('../src/lib/finances.ts');
  assert.match(service, /export async function deleteValuation\(propertyId: string, valuationId: string\)/);
  assert.match(service, /\.input\('PropertyId', sql\.UniqueIdentifier, propertyId\)/);
  assert.match(service, /\.input\('ValuationId', sql\.UniqueIdentifier, valuationId\)/);
  assert.match(service, /DELETE FROM dbo\.PropertyValuation\s+WHERE PropertyId = @PropertyId AND ValuationId = @ValuationId/);
  assert.match(service, /return result\.rowsAffected\[0\] === 1/);
});

test('DELETE route verifies authentication and rejects wrong property / invalid identifiers', () => {
  const route = contents('../src/app/api/properties/[id]/valuations/[valuationId]/route.ts');
  assert.match(route, /export async function DELETE\(/);
  assert.match(route, /await getWorkspaceContext\(\)/);
  assert.match(route, /propertyIdSchema\.safeParse\(id\)/);
  assert.match(route, /propertyIdSchema\.safeParse\(valuationId\)/);
  assert.match(route, /await deleteValuation\(id, valuationId\)/);
  assert.match(route, /Valuation not found on this property/);
});

test('delete control asks for confirmation and refreshes the financial summary', () => {
  const component = contents('../src/components/ValuationHistorySection.tsx');
  assert.match(component, /window\.confirm\(/);
  assert.match(component, /This cannot be undone/);
  assert.match(component, /method: 'DELETE'/);
  assert.match(component, /router\.refresh\(\)/);
});
