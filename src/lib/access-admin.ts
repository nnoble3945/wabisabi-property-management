import 'server-only';
import sql from 'mssql';
import { getPool } from '@/lib/db';
import type { WorkspaceContext } from '@/lib/auth';

export type MemberRecord = {
  userId:string; displayName:string; provider:string; providerSubject:string;
  role:'OWNER'|'EDITOR'|'VIEWER'; accessMode:'ALL'|'SELECTED'; isActive:boolean;
  propertyIds:string|null;
};
export type WorkspaceRecord = {workspaceId:string; name:string};
export type PropertyChoice = {propertyId:string; name:string};

export async function listWorkspaceMembers(ctx:WorkspaceContext):Promise<MemberRecord[]> {
  const pool=await getPool();
  const result=await pool.request().input('WorkspaceId',sql.UniqueIdentifier,ctx.workspaceId)
    .query<MemberRecord>(`
      SELECT u.UserId AS userId, u.DisplayName AS displayName,
        i.Provider AS provider, i.ProviderSubject AS providerSubject,
        m.[Role] AS role, m.AccessMode AS accessMode, m.IsActive AS isActive,
        STUFF((SELECT ','+CONVERT(varchar(36),a.PropertyId)
          FROM dbo.PropertyAccess a WHERE a.UserId=u.UserId
          ORDER BY a.PropertyId FOR XML PATH('')),1,1,'') AS propertyIds
      FROM dbo.WorkspaceMember m
      INNER JOIN dbo.AppUser u ON u.UserId=m.UserId
      INNER JOIN dbo.UserIdentity i ON i.UserId=u.UserId
      WHERE m.WorkspaceId=@WorkspaceId ORDER BY u.DisplayName
    `);
  return result.recordset;
}

export async function listWorkspaceProperties(ctx:WorkspaceContext):Promise<PropertyChoice[]> {
  const pool=await getPool();
  const result=await pool.request()
    .input('WorkspaceId',sql.UniqueIdentifier,ctx.workspaceId)
    .query<PropertyChoice>(`SELECT PropertyId AS propertyId, [Name] AS name
      FROM dbo.Property WHERE WorkspaceId=@WorkspaceId AND IsActive=1 ORDER BY [Name]`);
  return result.recordset;
}

export async function listWorkspaceNames(ctx:WorkspaceContext):Promise<WorkspaceRecord[]> {
  if(!ctx.isPlatformAdmin) return [{workspaceId:ctx.workspaceId,name:ctx.workspaceName}];
  const pool=await getPool();
  const result=await pool.request().query<WorkspaceRecord>(`SELECT WorkspaceId AS workspaceId,[Name] AS name FROM dbo.Workspace ORDER BY [Name]`);
  return result.recordset;
}

export type MemberChange = {provider:'aad'|'google';subject:string;displayName:string;
 role:'OWNER'|'EDITOR'|'VIEWER';accessMode:'ALL'|'SELECTED';propertyIds:string[]};

/**
 * Workspace owner may grant/modify access inside their workspace. Membership
 * is one-workspace-per-user in v1; another workspace's account cannot be taken.
 * Property grant IDs are checked in the same transaction before insertion.
 */
export async function saveWorkspaceMember(ctx:WorkspaceContext,data:MemberChange):Promise<void> {
  if(ctx.role!=='OWNER') throw new Error('Forbidden');
  const pool=await getPool();
  await pool.request()
    .input('WorkspaceId',sql.UniqueIdentifier,ctx.workspaceId)
    .input('ActorId',sql.UniqueIdentifier,ctx.userId)
    .input('Provider',sql.VarChar(20),data.provider)
    .input('Subject',sql.NVarChar(250),data.subject)
    .input('DisplayName',sql.NVarChar(150),data.displayName)
    .input('Role',sql.VarChar(10),data.role)
    .input('AccessMode',sql.VarChar(10),data.accessMode)
    .input('Ids',sql.NVarChar(sql.MAX),JSON.stringify(data.propertyIds))
    .query(`
      SET XACT_ABORT ON;
      BEGIN TRANSACTION;
      DECLARE @Target UNIQUEIDENTIFIER = (
        SELECT UserId FROM dbo.UserIdentity WITH (UPDLOCK,HOLDLOCK)
        WHERE Provider=@Provider AND ProviderSubject=@Subject
      );
      IF @Target IS NULL
      BEGIN
        SET @Target = NEWID();
        INSERT dbo.AppUser(UserId,DisplayName) VALUES(@Target,@DisplayName);
        INSERT dbo.UserIdentity(UserId,Provider,ProviderSubject) VALUES(@Target,@Provider,@Subject);
      END
      ELSE
      BEGIN
        IF EXISTS(SELECT 1 FROM dbo.WorkspaceMember WHERE UserId=@Target AND WorkspaceId<>@WorkspaceId)
          THROW 51060,'Identity is already associated with another workspace',1;
        IF @Target=(SELECT UserId FROM dbo.WorkspaceMember WHERE UserId=@Target AND [Role]='OWNER')
          AND @Role<>'OWNER'
          THROW 51061,'Cannot demote a workspace owner',1;
        UPDATE dbo.AppUser SET DisplayName=@DisplayName,IsActive=1 WHERE UserId=@Target;
      END;
      -- v1 has one workspace owner. Editors and Viewers can be added or revoked;
      -- ownership transfer requires a separate explicit workflow.
      IF @Role='OWNER' AND @Target<>@ActorId
        THROW 51066,'Creating another workspace owner is not supported',1;
      -- All selected property IDs must belong to the current workspace.
      IF EXISTS (
        SELECT 1 FROM OPENJSON(@Ids) j
        LEFT JOIN dbo.Property p ON p.PropertyId=TRY_CONVERT(uniqueidentifier,j.[value])
          AND p.WorkspaceId=@WorkspaceId AND p.IsActive=1
        WHERE p.PropertyId IS NULL
      ) THROW 51062,'A selected property is outside this workspace',1;
      IF @AccessMode='SELECTED' AND @Role='OWNER'
        THROW 51063,'Owners must have access to all workspace properties',1;
      IF EXISTS (SELECT 1 FROM dbo.WorkspaceMember WHERE UserId=@Target)
        UPDATE dbo.WorkspaceMember
        SET [Role]=@Role,AccessMode=@AccessMode,IsActive=1 WHERE UserId=@Target;
      ELSE
        INSERT dbo.WorkspaceMember(UserId,WorkspaceId,[Role],AccessMode)
        VALUES (@Target,@WorkspaceId,@Role,@AccessMode);
      DELETE FROM dbo.PropertyAccess WHERE UserId=@Target;
      IF @AccessMode='SELECTED'
        INSERT dbo.PropertyAccess(UserId,PropertyId)
        SELECT DISTINCT @Target,TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@Ids);
      COMMIT TRANSACTION;
    `);
}

export async function revokeWorkspaceMember(ctx:WorkspaceContext,userId:string):Promise<boolean> {
  if(ctx.role!=='OWNER' || ctx.userId.toLowerCase()===userId.toLowerCase()) return false;
  const pool=await getPool();
  const result=await pool.request()
    .input('WorkspaceId',sql.UniqueIdentifier,ctx.workspaceId)
    .input('UserId',sql.UniqueIdentifier,userId)
    .query(`UPDATE dbo.WorkspaceMember SET IsActive=0
      WHERE UserId=@UserId AND WorkspaceId=@WorkspaceId AND [Role]<>'OWNER';`);
  return result.rowsAffected[0]===1;
}

/** Platform admin provisions a separate workspace without becoming a member. */
export async function createSeparateWorkspace(ctx:WorkspaceContext,input:{
  name:string; provider:'aad'|'google';subject:string;displayName:string;
}):Promise<void> {
  if(!ctx.isPlatformAdmin) throw new Error('Forbidden');
  const pool=await getPool();
  await pool.request()
    .input('Name',sql.NVarChar(120),input.name)
    .input('Provider',sql.VarChar(20),input.provider)
    .input('Subject',sql.NVarChar(250),input.subject)
    .input('DisplayName',sql.NVarChar(150),input.displayName)
    .query(`
      SET XACT_ABORT ON;
      BEGIN TRANSACTION;
      IF EXISTS(SELECT 1 FROM dbo.UserIdentity WHERE Provider=@Provider AND ProviderSubject=@Subject)
        THROW 51065,'Identity already registered',1;
      DECLARE @NewWorkspace UNIQUEIDENTIFIER=NEWID(),@NewUser UNIQUEIDENTIFIER=NEWID();
      INSERT dbo.Workspace(WorkspaceId,[Name]) VALUES (@NewWorkspace,@Name);
      INSERT dbo.AppUser(UserId,DisplayName) VALUES (@NewUser,@DisplayName);
      INSERT dbo.UserIdentity(UserId,Provider,ProviderSubject) VALUES (@NewUser,@Provider,@Subject);
      INSERT dbo.WorkspaceMember(UserId,WorkspaceId,[Role],AccessMode)
        VALUES (@NewUser,@NewWorkspace,'OWNER','ALL');
      COMMIT TRANSACTION;
    `);
}
