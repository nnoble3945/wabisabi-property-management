import 'server-only';
import sql, { type Request } from 'mssql';
import { getPool } from '@/lib/db';
import { scopeRequest, propertyScopeSQL, type WorkspaceContext } from '@/lib/auth';
import type { MaintenanceTaskInput } from '@/lib/schemas';

export type MaintenanceStatus = 'OPEN' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED';
export type MaintenancePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type MaintenanceTaskRecord = {
  TaskId: string;
  PropertyId: string;
  PropertyName: string;
  Title: string;
  Description: string | null;
  Priority: MaintenancePriority;
  Status: MaintenanceStatus;
  DueDate: string | null;
  CompletedAt: string | null;
  EstimatedCost: number | null;
  ActualCost: number | null;
  CreatedAt: string;
};

const fields = `
  t.TaskId, t.PropertyId, p.Name AS PropertyName, t.Title, t.[Description],
  t.[Priority], t.[Status],
  CONVERT(varchar(10), t.DueDate, 23) AS DueDate,
  CONVERT(varchar(19), t.CompletedAt, 126) AS CompletedAt,
  t.EstimatedCost, t.ActualCost,
  CONVERT(varchar(19), t.CreatedAt, 126) AS CreatedAt
`;

function withInputs(request: Request, data: MaintenanceTaskInput) {
  return request
    .input('Title', sql.NVarChar(200), data.title)
    .input('Description', sql.NVarChar(sql.MAX), data.description)
    .input('Priority', sql.VarChar(10), data.priority)
    .input('Status', sql.VarChar(20), data.status)
    .input('DueDate', sql.Date, data.dueDate ? new Date(data.dueDate + 'T00:00:00Z') : null)
    .input('EstimatedCost', sql.Decimal(19, 2), data.estimatedCost)
    .input('ActualCost', sql.Decimal(19, 2), data.actualCost);
}

export async function listMaintenanceTasks(ctx:WorkspaceContext,propertyId?: string): Promise<MaintenanceTaskRecord[]> {
  const pool = await getPool();
  const result = await scopeRequest(pool.request(),ctx)
    .input('PropertyId', sql.UniqueIdentifier, propertyId ?? null)
    .query<MaintenanceTaskRecord>(`
      SELECT ${fields}
      FROM dbo.MaintenanceTask AS t
      INNER JOIN dbo.Property AS p ON p.PropertyId = t.PropertyId
      WHERE p.IsActive = 1 AND ${propertyScopeSQL}
        AND (@PropertyId IS NULL OR t.PropertyId = @PropertyId)
      ORDER BY
        CASE WHEN t.[Status] IN ('COMPLETED','CANCELLED') THEN 1 ELSE 0 END,
        CASE WHEN t.DueDate IS NULL THEN 1 ELSE 0 END,
        t.DueDate ASC,
        CASE t.[Priority] WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
        t.CreatedAt DESC;
    `);
  return result.recordset;
}

export async function createMaintenanceTask(data: MaintenanceTaskInput,ctx:WorkspaceContext): Promise<MaintenanceTaskRecord | null> {
  if (ctx.role === 'VIEWER') return null;
  const pool = await getPool();
  const result = await withInputs(scopeRequest(pool.request(),ctx)
    .input('PropertyId', sql.UniqueIdentifier, data.propertyId), data)
    .query<MaintenanceTaskRecord>(`
      DECLARE @Created TABLE (TaskId uniqueidentifier);
      INSERT INTO dbo.MaintenanceTask
        (PropertyId, Title, [Description], [Priority], [Status], DueDate,
         CompletedAt, EstimatedCost, ActualCost)
      OUTPUT INSERTED.TaskId INTO @Created
      SELECT p.PropertyId, @Title, @Description, @Priority, @Status, @DueDate,
        CASE WHEN @Status = 'COMPLETED' THEN SYSUTCDATETIME() ELSE NULL END,
        @EstimatedCost, @ActualCost
      FROM dbo.Property AS p
      WHERE p.PropertyId = @PropertyId AND p.IsActive = 1 AND ${propertyScopeSQL}
        AND EXISTS(SELECT 1 FROM dbo.WorkspaceMember AS m WHERE m.UserId=@UserId AND m.WorkspaceId=@WorkspaceId AND m.IsActive=1 AND m.[Role] IN ('OWNER','EDITOR'));

      SELECT ${fields}
      FROM dbo.MaintenanceTask AS t
      INNER JOIN dbo.Property AS p ON p.PropertyId = t.PropertyId
      WHERE t.TaskId IN (SELECT TaskId FROM @Created) AND ${propertyScopeSQL};
    `);
  return result.recordset[0] ?? null;
}

export async function updateMaintenanceTask(taskId: string, data: MaintenanceTaskInput,ctx:WorkspaceContext): Promise<MaintenanceTaskRecord | null> {
  if (ctx.role === 'VIEWER') return null;
  const pool = await getPool();
  const result = await withInputs(scopeRequest(pool.request(),ctx)
    .input('TaskId', sql.UniqueIdentifier, taskId)
    .input('PropertyId', sql.UniqueIdentifier, data.propertyId), data)
    .query<MaintenanceTaskRecord>(`
      DECLARE @Updated TABLE (TaskId uniqueidentifier);
      UPDATE t SET
        PropertyId = @PropertyId,
        Title = @Title, [Description] = @Description,
        [Priority] = @Priority, [Status] = @Status,
        DueDate = @DueDate, EstimatedCost = @EstimatedCost,
        ActualCost = @ActualCost,
        CompletedAt = CASE
          WHEN @Status = 'COMPLETED' THEN COALESCE(t.CompletedAt, SYSUTCDATETIME())
          ELSE NULL END,
        UpdatedAt = SYSUTCDATETIME()
      OUTPUT INSERTED.TaskId INTO @Updated
      FROM dbo.MaintenanceTask AS t
      INNER JOIN dbo.Property AS oldp ON oldp.PropertyId=t.PropertyId AND oldp.WorkspaceId=@WorkspaceId
      INNER JOIN dbo.Property AS p ON p.PropertyId = @PropertyId AND p.IsActive = 1
      WHERE t.TaskId = @TaskId AND ${propertyScopeSQL}
        AND EXISTS (SELECT 1 FROM dbo.WorkspaceMember AS oldMember
          WHERE oldMember.UserId=@UserId AND oldMember.WorkspaceId=@WorkspaceId
            AND oldMember.IsActive=1 AND
            (oldMember.AccessMode='ALL' OR EXISTS (
              SELECT 1 FROM dbo.PropertyAccess AS prior
              WHERE prior.UserId=@UserId AND prior.PropertyId=oldp.PropertyId)))
        AND EXISTS (SELECT 1 FROM dbo.WorkspaceMember AS m WHERE m.UserId=@UserId AND m.WorkspaceId=@WorkspaceId AND m.IsActive=1 AND m.[Role] IN ('OWNER','EDITOR'));

      SELECT ${fields}
      FROM dbo.MaintenanceTask AS t
      INNER JOIN dbo.Property AS p ON p.PropertyId = t.PropertyId
      WHERE t.TaskId IN (SELECT TaskId FROM @Updated) AND ${propertyScopeSQL};
    `);
  return result.recordset[0] ?? null;
}
