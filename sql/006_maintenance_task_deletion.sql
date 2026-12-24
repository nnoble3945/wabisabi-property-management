-- Apply after 005 and before deploying maintenance task deletion.
SET XACT_ABORT ON;

BEGIN TRY
  BEGIN TRANSACTION;

  IF COL_LENGTH('dbo.MaintenanceTask', 'HasGeneratedFollowUp') IS NULL
    ALTER TABLE dbo.MaintenanceTask ADD HasGeneratedFollowUp BIT NOT NULL
      CONSTRAINT DF_MaintenanceTask_HasGeneratedFollowUp DEFAULT (0);

  -- Preserve the generation record even if a follow-up is later deleted.
  EXEC sys.sp_executesql N'
    UPDATE t
    SET HasGeneratedFollowUp = 1
    FROM dbo.MaintenanceTask AS t
    WHERE t.HasGeneratedFollowUp = 0
      AND EXISTS (SELECT 1 FROM dbo.MaintenanceTask AS followUp
                  WHERE followUp.PreviousTaskId = t.TaskId);
  ';

  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
