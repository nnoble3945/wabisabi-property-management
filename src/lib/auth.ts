import 'server-only';
import { headers } from 'next/headers';
import sql, { type Request } from 'mssql';
import { getPool } from '@/lib/db';
import { appServiceIdentity, isBootstrapOwner, isLocalDevelopmentBypassEnabled, matchesEasyAuthPrincipal } from '@/lib/auth-policy.mjs';

export type IdentityProvider = 'aad' | 'google' | 'development';
export type SessionIdentity = {provider:IdentityProvider; subject:string; name:string};
export type WorkspaceRole = 'OWNER' | 'EDITOR' | 'VIEWER';
export type AccessMode = 'ALL' | 'SELECTED';
export type WorkspaceContext = {
  userId:string; displayName:string; isPlatformAdmin:boolean;
  workspaceId:string; workspaceName:string; role:WorkspaceRole; accessMode:AccessMode;
};

const scopeCondition = `p.WorkspaceId = @WorkspaceId AND EXISTS (
  SELECT 1 FROM dbo.WorkspaceMember AS allowedMember
  WHERE allowedMember.WorkspaceId = @WorkspaceId
    AND allowedMember.UserId = @UserId AND allowedMember.IsActive = 1
    AND (allowedMember.AccessMode = 'ALL' OR EXISTS (
      SELECT 1 FROM dbo.PropertyAccess AS grantAccess
      WHERE grantAccess.PropertyId = p.PropertyId AND grantAccess.UserId = @UserId
    ))
)`;

/**
 * Microsoft Entra and Google identities are issued by Azure Easy Auth.
 * Deployment MUST have App Service Authentication enabled at the edge;
 * only the proxy-injected principal headers may be used as identity.
 */
export async function getSessionIdentity():Promise<SessionIdentity|null> {
  if (isLocalDevelopmentBypassEnabled(process.env.NODE_ENV,process.env.DEV_AUTH_BYPASS)) {
    // Local development may deliberately emulate the configured owner; never
    // bootstrap legacy data from an arbitrary development-only identity.
    const localSubject=process.env.DEV_AUTH_SUBJECT;
    if(localSubject && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(localSubject))
      return {provider:'aad',subject:localSubject.toLowerCase(),name:'Local owner'};
    return {provider:'development',subject:'local-owner',name:'Local developer'};
  }
  const h = await headers();
  const identity=appServiceIdentity({
    authMode:process.env.APP_AUTH_MODE,
    siteName:process.env.WEBSITE_SITE_NAME,
    provider:h.get('x-ms-client-principal-idp'),
    subject:h.get('x-ms-client-principal-id'),
    name:h.get('x-ms-client-principal-name'),
  });
  if (!identity || !matchesEasyAuthPrincipal(h.get('x-ms-client-principal'),identity.provider)) return null;
  return identity;
}

function identityRequest(request:Request, identity:SessionIdentity) {
  return request.input('Provider',sql.VarChar(20),identity.provider)
    .input('Subject',sql.NVarChar(250),identity.subject);
}

/** One-time, idempotent bootstrap for the preexisting portfolio owner. */
async function bootstrapOwner(identity:SessionIdentity):Promise<void> {
  const allowed = isBootstrapOwner(identity,process.env.BOOTSTRAP_OWNER_PRINCIPAL_ID);
  if (!allowed) return;
  const pool = await getPool();
  await identityRequest(pool.request(),identity)
    .input('Name',sql.NVarChar(150),identity.name)
    .query(`
      SET XACT_ABORT ON;
      BEGIN TRANSACTION;
      DECLARE @Lock INT;
      EXEC @Lock = sp_getapplock @Resource='wabisabi-bootstrap-owner',
        @LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=5000;
      IF @Lock < 0 THROW 51040, 'Unable to obtain bootstrap lock', 1;
      DECLARE @Legacy UNIQUEIDENTIFIER = (SELECT WorkspaceId FROM dbo.Workspace WHERE WorkspaceKey='legacy');
      IF @Legacy IS NULL THROW 51041, 'Run workspace migration before starting this version', 1;
      IF NOT EXISTS (SELECT 1 FROM dbo.WorkspaceMember WHERE WorkspaceId=@Legacy AND [Role]='OWNER')
       AND NOT EXISTS (SELECT 1 FROM dbo.UserIdentity WHERE Provider=@Provider AND ProviderSubject=@Subject)
      BEGIN
        DECLARE @NewUser UNIQUEIDENTIFIER = NEWID();
        INSERT dbo.AppUser (UserId,DisplayName,IsPlatformAdmin) VALUES (@NewUser,@Name,1);
        INSERT dbo.UserIdentity (UserId,Provider,ProviderSubject) VALUES (@NewUser,@Provider,@Subject);
        INSERT dbo.WorkspaceMember(UserId,WorkspaceId,[Role],AccessMode)
          VALUES (@NewUser,@Legacy,'OWNER','ALL');
      END;
      COMMIT TRANSACTION;
    `);
}

/** Failure is closed: unknown identities and suspended memberships have no workspace. */
export async function getWorkspaceContext():Promise<WorkspaceContext|null> {
  const identity = await getSessionIdentity();
  if (!identity) return null;
  const pool = await getPool();
  const lookup = async () => identityRequest(pool.request(),identity)
    .query<WorkspaceContext>(`
      SELECT TOP 1 u.UserId AS userId, u.DisplayName AS displayName,
        u.IsPlatformAdmin AS isPlatformAdmin, w.WorkspaceId AS workspaceId,
        w.[Name] AS workspaceName, m.[Role] AS role, m.AccessMode AS accessMode
      FROM dbo.UserIdentity AS i
      INNER JOIN dbo.AppUser AS u ON u.UserId=i.UserId AND u.IsActive=1
      INNER JOIN dbo.WorkspaceMember AS m ON m.UserId=u.UserId AND m.IsActive=1
      INNER JOIN dbo.Workspace AS w ON w.WorkspaceId=m.WorkspaceId
      WHERE i.Provider=@Provider AND i.ProviderSubject=@Subject
    `);
  let result = await lookup();
  if (!result.recordset.length) {
    await bootstrapOwner(identity);
    result = await lookup();
  }
  return result.recordset[0] ?? null;
}

export function canWrite(ctx:WorkspaceContext):boolean {
  return ctx.role === 'OWNER' || ctx.role === 'EDITOR';
}
export function canManageMembers(ctx:WorkspaceContext):boolean {
  return ctx.role === 'OWNER';
}

/** Attach tenant/user identity to every property-list query. */
export function scopeRequest(request:Request,ctx:WorkspaceContext):Request {
  return request.input('WorkspaceId',sql.UniqueIdentifier,ctx.workspaceId)
    .input('UserId',sql.UniqueIdentifier,ctx.userId)
    .input('AccessMode',sql.VarChar(10),ctx.accessMode);
}

/** Use only with SQL queries where the property table is aliased as p. */
export const propertyScopeSQL = scopeCondition;

/** Check read/write access against the database; never trust a supplied property ID. */
export async function canAccessProperty(ctx:WorkspaceContext,id:string,write=false):Promise<boolean> {
  if (write && !canWrite(ctx)) return false;
  const pool=await getPool();
  const result=await scopeRequest(pool.request(),ctx)
    .input('PropertyId',sql.UniqueIdentifier,id)
    .query(`SELECT TOP 1 1 AS Allowed FROM dbo.Property AS p
      WHERE p.PropertyId=@PropertyId AND p.IsActive=1 AND ${scopeCondition}`);
  return result.recordset.length > 0;
}

export async function isAuthorized():Promise<boolean> {
  return (await getWorkspaceContext()) !== null;
}
