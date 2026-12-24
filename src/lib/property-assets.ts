import 'server-only';
import sql from 'mssql';
import { getPool } from '@/lib/db';
import { canWrite, propertyScopeSQL, scopeRequest, type WorkspaceContext } from '@/lib/auth';
import type { PropertyAssetInput, PropertyAssetUpdate } from '@/lib/schemas';

export type PropertyAssetRecord = {
  AssetId: string;
  PropertyId: string;
  Name: string;
  AssetType: string;
  InstalledOn: string | null;
  WarrantyExpiresOn: string | null;
  UsefulLifeYears: number | null;
  IsArchived: boolean;
};

const editableProperty = `
  p.IsActive = 1 AND ${propertyScopeSQL}
  AND EXISTS (
    SELECT 1 FROM dbo.WorkspaceMember AS m
    WHERE m.UserId = @UserId AND m.WorkspaceId = @WorkspaceId
      AND m.IsActive = 1 AND m.[Role] IN ('OWNER', 'EDITOR')
  )
`;

export async function listPropertyAssets(ctx: WorkspaceContext, propertyId?: string) {
  const pool = await getPool();
  const result = await scopeRequest(pool.request(), ctx)
    .input('PropertyId', sql.UniqueIdentifier, propertyId ?? null)
    .query<PropertyAssetRecord>(`
      SELECT a.AssetId, a.PropertyId, a.[Name], a.AssetType,
        CONVERT(varchar(10), a.InstalledOn, 23) AS InstalledOn,
        CONVERT(varchar(10), a.WarrantyExpiresOn, 23) AS WarrantyExpiresOn,
        a.UsefulLifeYears, a.IsArchived
      FROM dbo.PropertyAsset AS a
      INNER JOIN dbo.Property AS p ON p.PropertyId = a.PropertyId
      WHERE p.IsActive = 1 AND ${propertyScopeSQL}
        AND (@PropertyId IS NULL OR p.PropertyId = @PropertyId)
      ORDER BY a.IsArchived, a.[Name], a.AssetId;
    `);
  return result.recordset;
}

const sqlDate = (date: string | null) => date ? new Date(date + 'T00:00:00Z') : null;

export async function savePropertyAsset(
  ctx: WorkspaceContext,
  propertyId: string,
  input: PropertyAssetInput | PropertyAssetUpdate,
) {
  if (!canWrite(ctx)) return false;
  const pool = await getPool();
  const request = scopeRequest(pool.request(), ctx)
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .input('Name', sql.NVarChar(120), input.name)
    .input('AssetType', sql.NVarChar(80), input.assetType)
    .input('InstalledOn', sql.Date, sqlDate(input.installedOn))
    .input('WarrantyExpiresOn', sql.Date, sqlDate(input.warrantyExpiresOn))
    .input('UsefulLifeYears', sql.SmallInt, input.usefulLifeYears);

  const result = 'assetId' in input
    ? await request.input('AssetId', sql.UniqueIdentifier, input.assetId)
      .input('IsArchived', sql.Bit, input.isArchived)
      .query(`
        UPDATE a SET [Name] = @Name, AssetType = @AssetType, InstalledOn = @InstalledOn,
          WarrantyExpiresOn = @WarrantyExpiresOn, UsefulLifeYears = @UsefulLifeYears, IsArchived = @IsArchived
        FROM dbo.PropertyAsset AS a
        INNER JOIN dbo.Property AS p ON p.PropertyId = a.PropertyId
        WHERE a.AssetId = @AssetId AND p.PropertyId = @PropertyId AND ${editableProperty};
      `)
    : await request.query(`
        INSERT INTO dbo.PropertyAsset (PropertyId, [Name], AssetType, InstalledOn, WarrantyExpiresOn, UsefulLifeYears)
        SELECT p.PropertyId, @Name, @AssetType, @InstalledOn, @WarrantyExpiresOn, @UsefulLifeYears
        FROM dbo.Property AS p
        WHERE p.PropertyId = @PropertyId AND ${editableProperty};
      `);

  return result.rowsAffected[0] === 1;
}
