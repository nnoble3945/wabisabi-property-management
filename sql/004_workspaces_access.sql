-- WabiSabi: Workspace-based authorization
-- RUN MANUALLY in Azure SQL after backup, BEFORE deploying workspace-aware app.
-- Existing Property records are assigned to one legacy workspace; do not invite others
-- or enable Google until the application-level access checks are verified.
-- SQL Server compiles a batch before executing it. Statements that use
-- Property.WorkspaceId after ALTER TABLE must run in a separate compiled
-- statement (sp_executesql), otherwise error 207 occurs on first migration.
SET XACT_ABORT ON;
BEGIN TRY
  BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Workspace', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.Workspace (
    WorkspaceId UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_Workspace PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    [Name] NVARCHAR(120) NOT NULL,
    WorkspaceKey VARCHAR(30) NULL,
    CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_Workspace_Created DEFAULT SYSUTCDATETIME()
  );
END;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='UX_Workspace_Key' AND object_id=OBJECT_ID('dbo.Workspace'))
  CREATE UNIQUE INDEX UX_Workspace_Key ON dbo.Workspace(WorkspaceKey) WHERE WorkspaceKey IS NOT NULL;

IF OBJECT_ID('dbo.AppUser', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.AppUser (
    UserId UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_AppUser PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    DisplayName NVARCHAR(150) NOT NULL,
    IsPlatformAdmin BIT NOT NULL CONSTRAINT DF_AppUser_Admin DEFAULT (0),
    IsActive BIT NOT NULL CONSTRAINT DF_AppUser_Active DEFAULT (1),
    CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_AppUser_Created DEFAULT SYSUTCDATETIME()
  );
END;

IF OBJECT_ID('dbo.UserIdentity', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.UserIdentity (
    UserIdentityId UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_UserIdentity PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    UserId UNIQUEIDENTIFIER NOT NULL,
    Provider VARCHAR(20) NOT NULL CONSTRAINT CK_UserIdentity_Provider CHECK (Provider IN ('aad','google','development')),
    ProviderSubject NVARCHAR(250) NOT NULL,
    CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_UserIdentity_Created DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_UserIdentity_User FOREIGN KEY (UserId) REFERENCES dbo.AppUser(UserId),
    CONSTRAINT UQ_UserIdentity_Subject UNIQUE (Provider, ProviderSubject)
  );
END;

IF OBJECT_ID('dbo.WorkspaceMember', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.WorkspaceMember (
    UserId UNIQUEIDENTIFIER NOT NULL,
    WorkspaceId UNIQUEIDENTIFIER NOT NULL,
    [Role] VARCHAR(10) NOT NULL CONSTRAINT CK_WorkspaceMember_Role CHECK ([Role] IN ('OWNER','EDITOR','VIEWER')),
    AccessMode VARCHAR(10) NOT NULL CONSTRAINT DF_WorkspaceMember_Access DEFAULT ('ALL')
      CONSTRAINT CK_WorkspaceMember_Access CHECK (AccessMode IN ('ALL','SELECTED')),
    IsActive BIT NOT NULL CONSTRAINT DF_WorkspaceMember_Active DEFAULT (1),
    CONSTRAINT PK_WorkspaceMember PRIMARY KEY (UserId),
    CONSTRAINT FK_WorkspaceMember_User FOREIGN KEY (UserId) REFERENCES dbo.AppUser(UserId),
    CONSTRAINT FK_WorkspaceMember_Workspace FOREIGN KEY (WorkspaceId) REFERENCES dbo.Workspace(WorkspaceId),
    CONSTRAINT CK_WorkspaceMember_Owner CHECK ([Role] <> 'OWNER' OR AccessMode = 'ALL')
  );
END;

IF COL_LENGTH('dbo.Property', 'WorkspaceId') IS NULL
  ALTER TABLE dbo.Property ADD WorkspaceId UNIQUEIDENTIFIER NULL;

IF NOT EXISTS (SELECT 1 FROM dbo.Workspace WHERE WorkspaceKey='legacy')
  INSERT INTO dbo.Workspace ([Name], WorkspaceKey) VALUES ('My properties','legacy');

DECLARE @LegacyWorkspace UNIQUEIDENTIFIER =
 (SELECT WorkspaceId FROM dbo.Workspace WHERE WorkspaceKey='legacy');

-- Compile the following statements after the ALTER TABLE has completed.
-- All statements still participate in this same transaction.
EXEC sys.sp_executesql
  N'UPDATE dbo.Property SET WorkspaceId = @WorkspaceId WHERE WorkspaceId IS NULL;',
  N'@WorkspaceId UNIQUEIDENTIFIER',
  @WorkspaceId=@LegacyWorkspace;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys
               WHERE name='FK_Property_Workspace' AND parent_object_id=OBJECT_ID('dbo.Property'))
  EXEC sys.sp_executesql
    N'ALTER TABLE dbo.Property ADD CONSTRAINT FK_Property_Workspace
      FOREIGN KEY (WorkspaceId) REFERENCES dbo.Workspace(WorkspaceId);';

IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE name='IX_Property_Workspace' AND object_id=OBJECT_ID('dbo.Property'))
  EXEC sys.sp_executesql
    N'CREATE INDEX IX_Property_Workspace ON dbo.Property(WorkspaceId,IsActive);';

IF OBJECT_ID('dbo.PropertyAccess', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.PropertyAccess (
    UserId UNIQUEIDENTIFIER NOT NULL,
    PropertyId UNIQUEIDENTIFIER NOT NULL,
    CONSTRAINT PK_PropertyAccess PRIMARY KEY (UserId,PropertyId),
    CONSTRAINT FK_PropertyAccess_User FOREIGN KEY (UserId) REFERENCES dbo.AppUser(UserId),
    CONSTRAINT FK_PropertyAccess_Property FOREIGN KEY (PropertyId) REFERENCES dbo.Property(PropertyId)
  );
END;

  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
GO
-- Verify: SELECT COUNT(*) FROM dbo.Property WHERE WorkspaceId IS NULL; -- must be 0
-- Verify: SELECT WorkspaceId, Name FROM dbo.Workspace WHERE WorkspaceKey='legacy';
-- Important: existing application INSERTs do not specify WorkspaceId. Coordinate migration
-- with new app deployment; the new code sets WorkspaceId on every new property.
