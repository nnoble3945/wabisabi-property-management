import 'server-only';
import sql, { type Request } from 'mssql';
import { getPool } from '@/lib/db';
import { scopeRequest, propertyScopeSQL, type WorkspaceContext } from '@/lib/auth';
import type { MaintenanceStatusInput, MaintenanceTaskInput } from '@/lib/schemas';

export type MaintenanceStatus = 'OPEN' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED';
export type MaintenancePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type MaintenanceTaskRecord = {
  TaskId: string;
  PropertyId: string;
  PropertyName: string;
  AssetId: string | null;
  Title: string;
  Description: string | null;
  Priority: MaintenancePriority;
  Status: MaintenanceStatus;
  DueDate: string | null;
  CompletedAt: string | null;
  EstimatedCost: number | null;
  ActualCost: number | null;
  CompletionNotes: string | null;
  RepeatUnit: 'WEEKS' | 'MONTH' | null;
  RepeatEvery: number | null;
  CreatedAt: string;
};

const fields = `
  t.TaskId, t.PropertyId, t.AssetId, p.Name AS PropertyName, t.Title, t.[Description],
  t.[Priority], t.[Status],
  CONVERT(varchar(10), t.DueDate, 23) AS DueDate,
  CONVERT(varchar(19), t.CompletedAt, 126) AS CompletedAt,
  t.EstimatedCost, t.ActualCost, t.CompletionNotes, t.RepeatUnit, t.RepeatEvery,
  CONVERT(varchar(19), t.CreatedAt, 126) AS CreatedAt
`;

function withInputs(request: Request, data: MaintenanceTaskInput | MaintenanceStatusInput) {
  request.input('Status', sql.VarChar(20), data.status)
    .input('PropertyId', sql.UniqueIdentifier, 'propertyId' in data ? data.propertyId : null);
  if (!('propertyId' in data)) return request;
  return request
    .input('AssetId', sql.UniqueIdentifier, data.assetId ?? null)
    .input('AssetSpecified', sql.Bit, data.assetId !== undefined)
    .input('Title', sql.NVarChar(200), data.title)
    .input('Description', sql.NVarChar(sql.MAX), data.description)
    .input('Priority', sql.VarChar(10), data.priority)
    .input('DueDate', sql.Date, data.dueDate ? new Date(data.dueDate + 'T00:00:00Z') : null)
    .input('EstimatedCost', sql.Decimal(19, 2), data.estimatedCost)
    .input('ActualCost', sql.Decimal(19, 2), data.actualCost)
    .input('CompletionNotes', sql.NVarChar(sql.MAX), data.completionNotes ?? null)
    .input('NotesSpecified', sql.Bit, data.completionNotes !== undefined)
    .input('RepeatUnit', sql.VarChar(5), data.recurrence?.unit ?? null)
    .input('RepeatEvery', sql.SmallInt, data.recurrence?.every ?? null)
    .input('RepeatSpecified', sql.Bit, data.recurrence !== undefined);
}

// Keep a generation record after deletion so reopening a task cannot recreate a deleted follow-up.
const insertNextOccurrence = `
  DECLARE @Generated TABLE (PreviousTaskId uniqueidentifier);
  INSERT INTO dbo.MaintenanceTask
    (PropertyId, AssetId, Title, [Description], [Priority], [Status], DueDate, EstimatedCost,
     RepeatUnit, RepeatEvery, RepeatDay, PreviousTaskId)
  OUTPUT INSERTED.PreviousTaskId INTO @Generated
  SELECT t.PropertyId, t.AssetId, t.Title, t.[Description], t.[Priority], 'OPEN',
    CASE WHEN t.RepeatUnit = 'WEEKS' THEN DATEADD(week, t.RepeatEvery, t.DueDate)
      ELSE DATEADD(day, LEAST(t.RepeatDay, DAY(EOMONTH(nextMonth.StartDate))) - 1, nextMonth.StartDate)
    END,
    t.EstimatedCost, t.RepeatUnit, t.RepeatEvery, t.RepeatDay, t.TaskId
  FROM dbo.MaintenanceTask AS t
  INNER JOIN @Changed AS changed ON changed.TaskId = t.TaskId AND changed.WasCompleted = 0
  CROSS APPLY (VALUES (
    DATEADD(month, CASE WHEN t.RepeatUnit = 'MONTH' THEN t.RepeatEvery END,
      DATEFROMPARTS(YEAR(t.DueDate), MONTH(t.DueDate), 1))
  )) AS nextMonth(StartDate)
  WHERE t.[Status] = 'COMPLETED' AND t.RepeatUnit IS NOT NULL AND t.HasGeneratedFollowUp = 0
    AND NOT EXISTS (SELECT 1 FROM dbo.MaintenanceTask AS nextTask
                    WHERE nextTask.PreviousTaskId = t.TaskId);

  UPDATE t SET HasGeneratedFollowUp = 1
  FROM dbo.MaintenanceTask AS t
  INNER JOIN @Generated AS generated ON generated.PreviousTaskId = t.TaskId;
`;

function saveTaskBatch(write: string) {
  return `
    SET XACT_ABORT ON;
    BEGIN TRY
      BEGIN TRANSACTION;
      DECLARE @Changed TABLE (TaskId uniqueidentifier, WasCompleted bit);
      ${write}
      ${insertNextOccurrence}
      COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
      IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
      THROW;
    END CATCH;

    SELECT ${fields}
    FROM dbo.MaintenanceTask AS t
    INNER JOIN dbo.Property AS p ON p.PropertyId = t.PropertyId
    WHERE t.TaskId IN (SELECT TaskId FROM @Changed) AND ${propertyScopeSQL};
  `;
}

export async function listMaintenanceTasks(
  ctx: WorkspaceContext,
  propertyId?: string,
  { equipmentOnly = false }: { equipmentOnly?: boolean } = {},
): Promise<MaintenanceTaskRecord[]> {
  const pool = await getPool();
  const result = await scopeRequest(pool.request(),ctx)
    .input('PropertyId', sql.UniqueIdentifier, propertyId ?? null)
    .input('EquipmentOnly', sql.Bit, equipmentOnly)
    .query<MaintenanceTaskRecord>(`
      SELECT ${fields}
      FROM dbo.MaintenanceTask AS t
      INNER JOIN dbo.Property AS p ON p.PropertyId = t.PropertyId
      WHERE p.IsActive = 1 AND ${propertyScopeSQL}
        AND (@PropertyId IS NULL OR t.PropertyId = @PropertyId)
        AND (@EquipmentOnly = 0 OR t.AssetId IS NOT NULL)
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
  const result = await withInputs(scopeRequest(pool.request(),ctx), data)
    .query<MaintenanceTaskRecord>(saveTaskBatch(`
      INSERT INTO dbo.MaintenanceTask
        (PropertyId, AssetId, Title, [Description], [Priority], [Status], DueDate,
         CompletedAt, EstimatedCost, ActualCost, CompletionNotes, RepeatUnit, RepeatEvery, RepeatDay)
      OUTPUT INSERTED.TaskId, 0 INTO @Changed
      SELECT p.PropertyId, @AssetId, @Title, @Description, @Priority, @Status, @DueDate,
        CASE WHEN @Status = 'COMPLETED' THEN SYSUTCDATETIME() ELSE NULL END,
        @EstimatedCost, @ActualCost, @CompletionNotes, @RepeatUnit, @RepeatEvery,
        CASE WHEN @RepeatUnit = 'MONTH' THEN DAY(@DueDate) END
      FROM dbo.Property AS p
      WHERE p.PropertyId = @PropertyId AND p.IsActive = 1 AND ${propertyScopeSQL}
        AND (@AssetId IS NULL OR EXISTS (
          SELECT 1 FROM dbo.PropertyAsset AS a WITH (UPDLOCK, HOLDLOCK)
          WHERE a.PropertyId = p.PropertyId AND a.AssetId = @AssetId AND a.IsArchived = 0
        ))
        AND EXISTS(SELECT 1 FROM dbo.WorkspaceMember AS m WHERE m.UserId=@UserId AND m.WorkspaceId=@WorkspaceId AND m.IsActive=1 AND m.[Role] IN ('OWNER','EDITOR'));
    `));
  return result.recordset[0] ?? null;
}

export async function updateMaintenanceTask(taskId: string, data: MaintenanceTaskInput | MaintenanceStatusInput,ctx:WorkspaceContext): Promise<MaintenanceTaskRecord | null> {
  if (ctx.role === 'VIEWER') return null;
  const pool = await getPool();
  const fullEdit = 'propertyId' in data;
  // Quick actions only change status, so they use the due date currently saved in SQL.
  const edits = fullEdit ? `
        PropertyId = @PropertyId,
        AssetId = CASE WHEN @AssetSpecified = 1 THEN @AssetId
          WHEN t.PropertyId = @PropertyId THEN t.AssetId END,
        Title = @Title, [Description] = @Description,
        [Priority] = @Priority,
        DueDate = @DueDate, EstimatedCost = @EstimatedCost,
        ActualCost = @ActualCost,
        CompletionNotes = CASE WHEN @NotesSpecified = 1 THEN @CompletionNotes ELSE t.CompletionNotes END,
        RepeatUnit = recurrence.Unit,
        RepeatEvery = CASE WHEN @RepeatSpecified = 1 THEN @RepeatEvery ELSE t.RepeatEvery END,
        RepeatDay = CASE WHEN recurrence.Unit = 'MONTH' THEN
          CASE WHEN t.RepeatDay IS NULL OR t.DueDate <> @DueDate THEN DAY(@DueDate)
            ELSE t.RepeatDay END
          END,` : '';
  const recurrence = fullEdit ? `
      CROSS APPLY (VALUES (CASE WHEN @RepeatSpecified = 1 THEN @RepeatUnit ELSE t.RepeatUnit END))
        AS recurrence(Unit)` : '';
  const assetIsAvailable = fullEdit ? `
        AND (@AssetId IS NULL OR EXISTS (
          SELECT 1 FROM dbo.PropertyAsset AS a WITH (UPDLOCK, HOLDLOCK)
          WHERE a.PropertyId = p.PropertyId AND a.AssetId = @AssetId
            AND (a.IsArchived = 0 OR a.AssetId = t.AssetId)
        ))` : '';
  const result = await withInputs(scopeRequest(pool.request(),ctx)
    .input('TaskId', sql.UniqueIdentifier, taskId), data)
    .query<MaintenanceTaskRecord>(saveTaskBatch(`
      UPDATE t SET
        ${edits}
        [Status] = @Status,
        CompletedAt = CASE
          WHEN @Status = 'COMPLETED' THEN COALESCE(t.CompletedAt, SYSUTCDATETIME())
          ELSE NULL END,
        UpdatedAt = SYSUTCDATETIME()
      OUTPUT INSERTED.TaskId, CASE WHEN DELETED.[Status] = 'COMPLETED' THEN 1 ELSE 0 END
        INTO @Changed
      FROM dbo.MaintenanceTask AS t
      INNER JOIN dbo.Property AS oldp ON oldp.PropertyId=t.PropertyId AND oldp.WorkspaceId=@WorkspaceId
      INNER JOIN dbo.Property AS p ON p.PropertyId = COALESCE(@PropertyId, t.PropertyId) AND p.IsActive = 1
      ${recurrence}
      WHERE t.TaskId = @TaskId AND ${propertyScopeSQL}
        ${assetIsAvailable}
        AND EXISTS (SELECT 1 FROM dbo.WorkspaceMember AS oldMember
          WHERE oldMember.UserId=@UserId AND oldMember.WorkspaceId=@WorkspaceId
            AND oldMember.IsActive=1 AND
            (oldMember.AccessMode='ALL' OR EXISTS (
              SELECT 1 FROM dbo.PropertyAccess AS prior
              WHERE prior.UserId=@UserId AND prior.PropertyId=oldp.PropertyId)))
        AND EXISTS (SELECT 1 FROM dbo.WorkspaceMember AS m WHERE m.UserId=@UserId AND m.WorkspaceId=@WorkspaceId AND m.IsActive=1 AND m.[Role] IN ('OWNER','EDITOR'));

    `));
  return result.recordset[0] ?? null;
}

export async function deleteMaintenanceTask(taskId: string, ctx: WorkspaceContext): Promise<boolean> {
  if (ctx.role === 'VIEWER') return false;
  const pool = await getPool();
  const result = await scopeRequest(pool.request(), ctx)
    .input('TaskId', sql.UniqueIdentifier, taskId)
    .query<{ Deleted: boolean }>(`
      SET XACT_ABORT ON;
      BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Target uniqueidentifier, @PreviousTaskId uniqueidentifier;
        SELECT @Target = t.TaskId, @PreviousTaskId = t.PreviousTaskId
        FROM dbo.MaintenanceTask AS t WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Property AS p ON p.PropertyId = t.PropertyId
        WHERE t.TaskId = @TaskId AND p.IsActive = 1 AND ${propertyScopeSQL}
          AND EXISTS (SELECT 1 FROM dbo.WorkspaceMember AS m
            WHERE m.UserId = @UserId AND m.WorkspaceId = @WorkspaceId
              AND m.IsActive = 1 AND m.[Role] IN ('OWNER', 'EDITOR'));

        -- Also covers follow-ups generated by the previous build during rollout.
        UPDATE dbo.MaintenanceTask SET HasGeneratedFollowUp = 1
        WHERE TaskId = @PreviousTaskId AND HasGeneratedFollowUp = 0;

        -- Detach the next occurrence before deleting its predecessor.
        UPDATE dbo.MaintenanceTask SET PreviousTaskId = NULL
        WHERE PreviousTaskId = @Target;

        DELETE FROM dbo.MaintenanceTask WHERE TaskId = @Target;
        DECLARE @Deleted bit = CASE WHEN @@ROWCOUNT = 1 THEN 1 ELSE 0 END;

        COMMIT TRANSACTION;
        SELECT @Deleted AS Deleted;
      END TRY
      BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
      END CATCH;
    `);
  return result.recordset[0]?.Deleted === true;
}
