import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Structural regression checks only. Local authenticated API testing is still
// necessary to verify real SQL persistence and refreshed calculations.
const contents = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('valuation editing updates the existing row using both property and valuation IDs', () => {
  const service = contents('../src/lib/finances.ts');
  assert.match(service, /export async function editValuation\(/);
  assert.match(service, /\.input\('PropertyId', sql\.UniqueIdentifier, propertyId\)/);
  assert.match(service, /\.input\('ValuationId', sql\.UniqueIdentifier, valuationId\)/);
  assert.match(service, /UPDATE dbo\.PropertyValuation\s+SET EstimatedValue = @EstimatedValue,/);
  assert.match(service, /AsOfDate = @AsOfDate,/);
  assert.match(service, /SourceName = @SourceName/);
  assert.match(service, /WHERE PropertyId = @PropertyId AND ValuationId = @ValuationId/);
  assert.match(service, /OUTPUT INSERTED\.ValuationId INTO @Updated/);
  assert.match(service, /return result\.recordset\[0\] \?\? null/);
});

test('PATCH authorizes, validates input, returns 404 when row absent, and handles errors', () => {
  const route = contents('../src/app/api/properties/[id]/valuations/[valuationId]/route.ts');
  assert.match(route, /export async function PATCH\(/);
  assert.match(route, /await getWorkspaceContext\(\)/);
  assert.match(route, /propertyIdSchema\.safeParse\(id\)/);
  assert.match(route, /propertyIdSchema\.safeParse\(valuationId\)/);
  assert.match(route, /valuationInputSchema\.safeParse\(body\)/);
  assert.match(route, /await editValuation\(id, valuationId, parsed\.data\)/);
  assert.match(route, /Valuation not found on this property/);
  assert.match(route, /isTransientSqlError\(error\)/);
});

test('inline edit form prefills the record, saves with PATCH, and allows Cancel', () => {
  const form = contents('../src/components/ValuationEditRow.tsx');
  assert.match(form, /useState\(String\(valuation\.EstimatedValue\)\)/);
  assert.match(form, /useState\(valuation\.AsOfDate\)/);
  assert.match(form, /useState\(valuation\.SourceName\)/);
  assert.match(form, /method: 'PATCH'/);
  assert.match(form, /onSaved\(\)/);
  assert.match(form, /onClick=\{onCancel\}/);
  const table = contents('../src/components/ValuationHistorySection.tsx');
  assert.match(table, /<ValuationEditRow/);
  assert.match(table, /setEditingId\(row\.ValuationId\)/);
  assert.match(table, /setEditingId\(null\); router\.refresh\(\)/);
});
