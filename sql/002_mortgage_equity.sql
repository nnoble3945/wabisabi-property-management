-- F02.2: Mortgage balance and PITI tracking. Apply as an authorized SQL migration
-- to sqldb-wabisabi-pm-dev BEFORE deploying the F02.2 application.
-- Idempotent, additive migration; does not modify existing mortgage/property records.

IF OBJECT_ID('dbo.Mortgage', 'U') IS NULL
  THROW 51002, 'Migration 001 must be applied first: dbo.Mortgage missing.', 1;
GO

IF COL_LENGTH('dbo.Mortgage', 'CurrentBalance') IS NULL
  ALTER TABLE dbo.Mortgage ADD CurrentBalance DECIMAL(19,2) NULL;
GO
IF COL_LENGTH('dbo.Mortgage', 'BalanceAsOfDate') IS NULL
  ALTER TABLE dbo.Mortgage ADD BalanceAsOfDate DATE NULL;
GO
IF COL_LENGTH('dbo.Mortgage', 'MonthlyPITI') IS NULL
  ALTER TABLE dbo.Mortgage ADD MonthlyPITI DECIMAL(19,2) NULL;
GO
IF COL_LENGTH('dbo.Mortgage', 'UpdatedAt') IS NULL
  ALTER TABLE dbo.Mortgage ADD UpdatedAt DATETIME2(3) NOT NULL
    CONSTRAINT DF_Mortgage_UpdatedAt DEFAULT SYSUTCDATETIME();
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Mortgage_CurrentBalance' AND parent_object_id = OBJECT_ID('dbo.Mortgage'))
  ALTER TABLE dbo.Mortgage ADD CONSTRAINT CK_Mortgage_CurrentBalance
    CHECK (CurrentBalance IS NULL OR CurrentBalance >= 0);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Mortgage_MonthlyPITI' AND parent_object_id = OBJECT_ID('dbo.Mortgage'))
  ALTER TABLE dbo.Mortgage ADD CONSTRAINT CK_Mortgage_MonthlyPITI
    CHECK (MonthlyPITI IS NULL OR MonthlyPITI >= 0);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Mortgage_BalanceAsOfDate' AND parent_object_id = OBJECT_ID('dbo.Mortgage'))
  ALTER TABLE dbo.Mortgage ADD CONSTRAINT CK_Mortgage_BalanceAsOfDate
    CHECK ((CurrentBalance IS NULL AND BalanceAsOfDate IS NULL)
        OR (CurrentBalance IS NOT NULL AND BalanceAsOfDate IS NOT NULL));
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Mortgage_PropertyActive' AND object_id = OBJECT_ID('dbo.Mortgage'))
  CREATE INDEX IX_Mortgage_PropertyActive ON dbo.Mortgage (PropertyId, IsActive);
GO

-- Verify:
-- SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS
-- WHERE TABLE_SCHEMA='dbo' AND TABLE_NAME='Mortgage';
-- SELECT COUNT(*) AS PropertyCount FROM dbo.Property;
-- SELECT COUNT(*) AS MortgageCount FROM dbo.Mortgage;
