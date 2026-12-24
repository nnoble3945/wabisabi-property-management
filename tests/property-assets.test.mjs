import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  createPropertyAssetSchema,
  maintenanceTaskInputSchema,
  updatePropertyAssetSchema,
} from '../src/lib/schemas.ts';

const assetId = '00000000-0000-0000-0000-000000000004';
const asset = {
  name: 'Water heater',
  assetType: 'Plumbing',
  installedOn: null,
  warrantyExpiresOn: null,
  usefulLifeYears: null,
};
const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('equipment accepts unknown dates and validates warranty dates, useful life, and archive updates', () => {
  assert.equal(createPropertyAssetSchema.safeParse(asset).success, true);
  assert.equal(createPropertyAssetSchema.safeParse({
    ...asset, installedOn:'2026-01-10', warrantyExpiresOn:'2026-01-09',
  }).success, false);
  assert.equal(createPropertyAssetSchema.safeParse({ ...asset, usefulLifeYears:0 }).success, false);
  assert.equal(createPropertyAssetSchema.safeParse({
    ...asset, installedOn:'2026-01-10', warrantyExpiresOn:'2032-01-10', usefulLifeYears:12,
  }).success, true);
  assert.equal(updatePropertyAssetSchema.safeParse({ ...asset, assetId, isArchived:true }).success, true);
});

test('an equipment link is optional and accepts only a GUID or an explicit clear', () => {
  const task = {
    propertyId:'00000000-0000-0000-0000-000000000003',
    title:'Flush tank', description:null, priority:'MEDIUM', status:'OPEN',
    dueDate:null, estimatedCost:null, actualCost:null,
  };
  assert.equal(maintenanceTaskInputSchema.safeParse(task).success, true);
  assert.equal(maintenanceTaskInputSchema.safeParse({ ...task, assetId }).success, true);
  assert.equal(maintenanceTaskInputSchema.safeParse({ ...task, assetId:null }).success, true);
  assert.equal(maintenanceTaskInputSchema.safeParse({ ...task, assetId:'water heater' }).success, false);
});

test('equipment writes and maintenance links enforce property scope', () => {
  const route = source('../src/app/api/properties/[id]/assets/route.ts');
  const assets = source('../src/lib/property-assets.ts');
  const maintenance = source('../src/lib/maintenance.ts');
  const migration = source('../sql/007_property_equipment.sql');

  assert.match(route, /getWorkspaceContext[\s\S]*canWrite\(auth\)[\s\S]*propertyIdSchema\.safeParse/);
  assert.match(assets, /a\.AssetId = @AssetId AND p\.PropertyId = @PropertyId AND \$\{editableProperty\}/);
  assert.match(assets, /p\.IsActive = 1 AND \$\{propertyScopeSQL\}/);
  assert.match(migration, /FOREIGN KEY \(PropertyId, AssetId\) REFERENCES dbo\.PropertyAsset\(PropertyId, AssetId\)/);
  assert.match(maintenance, /a\.PropertyId = p\.PropertyId AND a\.AssetId = @AssetId AND a\.IsArchived = 0/);
  assert.match(maintenance, /AND \(a\.IsArchived = 0 OR a\.AssetId = t\.AssetId\)/);
  assert.match(maintenance, /SELECT t\.PropertyId, t\.AssetId, t\.Title/);
});
