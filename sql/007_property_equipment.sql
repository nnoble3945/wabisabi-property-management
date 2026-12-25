-- Apply after 006 and before deploying the equipment register.
SET XACT_ABORT ON;

BEGIN TRY
  BEGIN TRANSACTION;

  IF OBJECT_ID('dbo.PropertyAsset', 'U') IS NULL
    CREATE TABLE dbo.PropertyAsset (
      AssetId UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_PropertyAsset PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
      PropertyId UNIQUEIDENTIFIER NOT NULL,
      [Name] NVARCHAR(120) NOT NULL,
      AssetType NVARCHAR(80) NOT NULL,
      InstalledOn DATE NULL,
      WarrantyExpiresOn DATE NULL,
      UsefulLifeYears SMALLINT NULL,
      IsArchived BIT NOT NULL CONSTRAINT DF_PropertyAsset_IsArchived DEFAULT (0),
      CONSTRAINT FK_PropertyAsset_Property FOREIGN KEY (PropertyId) REFERENCES dbo.Property(PropertyId),
      CONSTRAINT UQ_PropertyAsset_Property_Asset UNIQUE (PropertyId, AssetId),
      CONSTRAINT CK_PropertyAsset_UsefulLife CHECK (UsefulLifeYears BETWEEN 1 AND 200),
      CONSTRAINT CK_PropertyAsset_WarrantyDate CHECK (WarrantyExpiresOn >= InstalledOn)
    );

  IF COL_LENGTH('dbo.MaintenanceTask', 'AssetId') IS NULL
    ALTER TABLE dbo.MaintenanceTask ADD AssetId UNIQUEIDENTIFIER NULL;

  -- Compile after AssetId exists so this also works on a first run.
  EXEC sys.sp_executesql N'
    IF OBJECT_ID(''dbo.FK_MaintenanceTask_PropertyAsset'', ''F'') IS NULL
      ALTER TABLE dbo.MaintenanceTask ADD CONSTRAINT FK_MaintenanceTask_PropertyAsset
        FOREIGN KEY (PropertyId, AssetId) REFERENCES dbo.PropertyAsset(PropertyId, AssetId);
  ';

  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
