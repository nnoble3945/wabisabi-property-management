import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {appServiceIdentity,isBootstrapOwner,isLocalDevelopmentBypassEnabled,matchesEasyAuthPrincipal} from '../src/lib/auth-policy.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const entra='e5f995a9-d3a0-42be-8da2-940030106f77';
const headers={authMode:'azure',siteName:'app-wabisabi-pm-dev',provider:'aad',subject:entra,name:'Owner'};

test('Easy Auth identity requires trusted App Service settings and supported providers',()=>{
  assert.deepEqual(appServiceIdentity(headers),{provider:'aad',subject:entra,name:'Owner'});
  assert.equal(appServiceIdentity({...headers,siteName:undefined}),null);
  assert.equal(appServiceIdentity({...headers,authMode:'other'}),null);
  assert.equal(appServiceIdentity({...headers,provider:'unsupported'}),null);
  assert.equal(appServiceIdentity({...headers,subject:'email@example.com'}),null);
  assert.deepEqual(appServiceIdentity({...headers,provider:'google',subject:'google-12345'}),
    {provider:'google',subject:'google-12345',name:'Owner'});
});

test('bootstrap owner can only be explicit Entra principal, never Google or local bypass',()=>{
  const owner=appServiceIdentity(headers);
  assert.equal(isBootstrapOwner(owner,entra),true);
  assert.equal(isBootstrapOwner(owner,'d1b45b2d-23e3-4f6e-8e92-d6f42b07d45a'),false);
  assert.equal(isBootstrapOwner({...owner,provider:'google'},entra),false);
  assert.equal(isBootstrapOwner(null,entra),false);
  assert.equal(isLocalDevelopmentBypassEnabled('production','true'),false);
  const service=read('../src/lib/auth.ts');
  assert.match(service,/const allowed = isBootstrapOwner\(identity,process\.env\.BOOTSTRAP_OWNER_PRINCIPAL_ID\)/);
  assert.doesNotMatch(service,/identity\.provider === 'development'\s*\?/);
});

test('schema migrates existing properties and defines separate workspaces with identity permissions',()=>{
  const ddl=read('../sql/004_workspaces_access.sql');
  for(const item of ['dbo.Workspace','dbo.AppUser','dbo.UserIdentity','dbo.WorkspaceMember','dbo.PropertyAccess']) {
    assert.ok(ddl.includes(item));
  }
  // SQL Server compiles the new WorkspaceId column reference in a later statement.
  assert.match(ddl,/UPDATE dbo\.Property SET WorkspaceId = @WorkspaceId WHERE WorkspaceId IS NULL/);
  assert.match(ddl,/@WorkspaceId=@LegacyWorkspace/);
  assert.match(ddl,/WHERE WorkspaceKey IS NOT NULL/);
  assert.match(ddl,/WorkspaceId UNIQUEIDENTIFIER NULL/);
  assert.match(ddl,/CK_WorkspaceMember_Owner/);
});

test('portfolio and maintenance list queries require current active property grants',()=>{
  const auth=read('../src/lib/auth.ts');
  const properties=read('../src/lib/properties.ts');
  const finances=read('../src/lib/portfolio-financials.ts');
  const tasks=read('../src/lib/maintenance.ts');
  assert.match(auth,/allowedMember\.IsActive = 1/);
  assert.match(auth,/grantAccess\.PropertyId = p\.PropertyId AND grantAccess\.UserId = @UserId/);
  for(const code of [properties,finances,tasks]) {
    assert.match(code,/propertyScopeSQL/);
    assert.match(code,/scopeRequest\(pool\.request\(\),ctx\)/);
  }
  assert.match(properties,/WorkspaceId\s*\n\s*\)/);
  assert.match(tasks,/oldp\.WorkspaceId=@WorkspaceId/);
});

test('each property, mortgage and valuation API has a signed-in authorization gate',()=>{
  const routes=[
    '../src/app/api/properties/route.ts',
    '../src/app/api/properties/[id]/route.ts',
    '../src/app/api/properties/[id]/mortgages/route.ts',
    '../src/app/api/properties/[id]/mortgages/[mortgageId]/route.ts',
    '../src/app/api/properties/[id]/valuations/route.ts',
    '../src/app/api/properties/[id]/valuations/[valuationId]/route.ts',
    '../src/app/api/maintenance/route.ts',
    '../src/app/api/maintenance/[id]/route.ts',
  ];
  for(const path of routes) assert.match(read(path),/getWorkspaceContext\(\)/,path);
  for(const path of routes.slice(3,6)) assert.match(read(path),/canAccessProperty\(auth,id,true\)/,path);
});

test('administration is owner-gated; platform admin does not bypass property ACL',()=>{
  const auth=read('../src/lib/auth.ts');
  const admin=read('../src/lib/access-admin.ts');
  const memberAPI=read('../src/app/api/admin/members/route.ts');
  const workspaceAPI=read('../src/app/api/admin/workspaces/route.ts');
  assert.match(auth,/ctx\.role === 'OWNER'/);
  assert.match(admin,/if\(!ctx\.isPlatformAdmin\) throw new Error\('Forbidden'\)/);
  assert.match(memberAPI,/canManageMembers\(ctx\)/);
  assert.match(workspaceAPI,/!ctx\?\.isPlatformAdmin/);
  assert.doesNotMatch(auth,/ctx\.isPlatformAdmin\s*\|\|/);
  assert.match(admin,/Identity is already associated with another workspace/);
  assert.match(admin,/A selected property is outside this workspace/);
});

test('Google and Microsoft sign-in use Azure App Service provider routes',()=>{
  // The page renders the shared provider actions; URLs live in that component.
  const signin=read('../src/app/signin/page.tsx');
  assert.match(signin,/<AuthProviderLinks \/>/);
  const providerLinks=read('../src/components/AuthLandingShell.tsx');
  assert.match(providerLinks,/\/\.auth\/login\/aad\?post_login_redirect_uri=\//);
  assert.match(providerLinks,/\/\.auth\/login\/google\?post_login_redirect_uri=\//);
  const account=read('../src/app/account/page.tsx');
  assert.match(account,/getSessionIdentity/);
  assert.match(account,/identity\.subject/);
});


test('Easy Auth claim header must be present and match the provider',()=>{
  const encoded=Buffer.from(JSON.stringify({auth_typ:'google',claims:[]})).toString('base64');
  assert.equal(matchesEasyAuthPrincipal(encoded,'google'),true);
  assert.equal(matchesEasyAuthPrincipal(encoded,'aad'),false);
  assert.equal(matchesEasyAuthPrincipal(null,'google'),false);
  assert.equal(matchesEasyAuthPrincipal('bad-base64','google'),false);
  const auth=read('../src/lib/auth.ts');
  assert.match(auth,/matchesEasyAuthPrincipal\(h\.get\('x-ms-client-principal'\),identity\.provider\)/);
});
