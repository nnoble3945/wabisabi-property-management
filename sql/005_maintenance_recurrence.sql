-- Apply after 004 and before deploying recurring maintenance.
SET XACT_ABORT ON;

BEGIN TRY
  BEGIN TRANSACTION;

  IF COL_LENGTH('dbo.MaintenanceTask', 'RepeatUnit') IS NULL
  BEGIN
    ALTER TABLE dbo.MaintenanceTask ADD
      RepeatUnit VARCHAR(5) NULL,
      RepeatEvery SMALLINT NULL,
      RepeatDay TINYINT NULL,
      PreviousTaskId UNIQUEIDENTIFIER NULL,
      CompletionNotes NVARCHAR(MAX) NULL;
  END;

  -- Compile references after the new columns exist on a first run.
  EXEC sys.sp_executesql N'
    IF OBJECT_ID(''dbo.CK_MaintenanceTask_Recurrence'', ''C'') IS NULL
      ALTER TABLE dbo.MaintenanceTask ADD CONSTRAINT CK_MaintenanceTask_Recurrence CHECK (
        (RepeatUnit IS NULL AND RepeatEvery IS NULL AND RepeatDay IS NULL)
        OR (DueDate IS NOT NULL AND RepeatUnit IS NOT NULL AND RepeatEvery IS NOT NULL AND (
          (RepeatUnit = ''WEEKS'' AND RepeatEvery BETWEEN 1 AND 520 AND RepeatDay IS NULL)
          OR (RepeatUnit = ''MONTH'' AND RepeatEvery BETWEEN 1 AND 120
              AND RepeatDay IS NOT NULL AND RepeatDay BETWEEN 1 AND 31)
        ))
      );

    IF OBJECT_ID(''dbo.FK_MaintenanceTask_PreviousTask'', ''F'') IS NULL
      ALTER TABLE dbo.MaintenanceTask ADD CONSTRAINT FK_MaintenanceTask_PreviousTask
        FOREIGN KEY (PreviousTaskId) REFERENCES dbo.MaintenanceTask(TaskId);

    IF NOT EXISTS (SELECT 1 FROM sys.indexes
                   WHERE object_id = OBJECT_ID(''dbo.MaintenanceTask'')
                     AND name = ''UX_MaintenanceTask_PreviousTask'')
      CREATE UNIQUE INDEX UX_MaintenanceTask_PreviousTask
        ON dbo.MaintenanceTask (PreviousTaskId) WHERE PreviousTaskId IS NOT NULL;
  ';

  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
