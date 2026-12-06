import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const migration = readFileSync(new URL('../sql/004_workspaces_access.sql', import.meta.url), 'utf8');

test('migration defers new Property.WorkspaceId references until column exists', () => {
  assert.match(migration, /ALTER TABLE dbo\.Property ADD WorkspaceId UNIQUEIDENTIFIER NULL/);
  assert.match(migration, /EXEC sys\.sp_executesql\s+N'UPDATE dbo\.Property SET WorkspaceId = @WorkspaceId WHERE WorkspaceId IS NULL;'/);
  assert.match(migration, /N'@WorkspaceId UNIQUEIDENTIFIER'/);
  assert.match(migration, /EXEC sys\.sp_executesql\s+N'ALTER TABLE dbo\.Property ADD CONSTRAINT FK_Property_Workspace/);
  assert.match(migration, /EXEC sys\.sp_executesql\s+N'CREATE INDEX IX_Property_Workspace ON dbo\.Property\(WorkspaceId,IsActive\);'/);
  assert.doesNotMatch(migration, /^UPDATE dbo\.Property SET WorkspaceId/m);
});

test('migration is transactional and re-runnable after an unsuccessful first attempt', () => {
  assert.match(migration, /SET XACT_ABORT ON/);
  assert.match(migration, /BEGIN TRY\s+BEGIN TRANSACTION/);
  assert.match(migration, /COMMIT TRANSACTION;\s+END TRY\s+BEGIN CATCH/);
  assert.match(migration, /IF XACT_STATE\(\) <> 0 ROLLBACK TRANSACTION/);
  assert.match(migration, /IF COL_LENGTH\('dbo\.Property', 'WorkspaceId'\) IS NULL/);
  assert.match(migration, /IF NOT EXISTS \(SELECT 1 FROM dbo\.Workspace WHERE WorkspaceKey='legacy'\)/);
});
