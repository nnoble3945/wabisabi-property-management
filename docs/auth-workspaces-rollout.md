# Authentication, Workspaces and Property Access — rollout

## Scope

Use one Azure App Service and one Azure SQL database for isolated WabiSabi
workspaces. Microsoft Entra and Google authenticate users through **Azure
App Service Authentication (Easy Auth)**. WabiSabi itself authorizes access
using immutable provider identifiers and workspace membership.

**Do not deploy this branch until the migration, bootstrap setting and
two-account isolation plan below are prepared.** This is a security-sensitive
schema change and requires Dev verification before inviting anyone.

### v1 behavior

- One workspace per user identity. Each workspace contains its own properties,
  maintenance records, mortgages, valuations and portfolio summaries.
- Roles: **one Owner per workspace** (all properties and member management), **Editor**
  (manage allowed properties), **Viewer** (read allowed properties).
- Optional **Selected properties** restricts Editor/Viewer access to a list.
  Selected-property Editors cannot create a new property; an Owner must grant
  access or create it. Owners always have All-property access.
- Platform admin can provision a new workspace and its owner **without
  joining it**. Platform admin is **not** exempt from workspace data checks.
  Infrastructural Azure SQL administrators can still access raw database data.
- Unapproved users can sign in and visit `/account` for the identity code.
  An Owner grants access through **Users & access**; email isn't used as
  authorization evidence.
- Existing property data is assigned to a single legacy workspace by the
  migration, and only the exact configured Microsoft Entra bootstrap identity
  can initially claim that workspace.
- No automatic linking of Google and Entra identities by email. They are
  distinct accounts unless an owner explicitly registers both identities
  (future account-linking work).
- No user email invitation delivery or automatic self-registration in v1.
- Transferring ownership or creating additional Owners needs a later dedicated
  workflow; current administrators can add/revoke Editor and Viewer accounts.
- No change to the financial calculation logic or maintenance scheduling.

## Migration 004: SQL Server batch compilation

SQL Server can report `Msg 207: Invalid column name 'WorkspaceId'` if
`ALTER TABLE dbo.Property ADD WorkspaceId` and a subsequent `UPDATE` run
in the same compiled batch. This was fixed by compiling the UPDATE,
foreign key, and index creation through `sys.sp_executesql` after the
column is added. The corrected migration also uses TRY/CATCH with rollback.

If you attempted an earlier version, do **not** assume the migration
succeeded because a later `GO` batch reported success. In your SQL
query session, verify:

```sql
SELECT DB_NAME() AS DatabaseName,
       @@TRANCOUNT AS OpenTransactions,
       XACT_STATE() AS TransactionState,
       COL_LENGTH('dbo.Property','WorkspaceId') AS WorkspaceIdColumnBytes;
```

If `OpenTransactions` is not zero, investigate the existing transaction
before retrying. If it belongs only to the failed migration, roll it back
in that session. If `WorkspaceIdColumnBytes` is NULL, the column is not
present. Confirm you have a verified Dev backup/recovery point, fetch the
corrected `sql/004_workspaces_access.sql`, and rerun the **entire** script
in the authorized Dev database. The migration checks for existing
objects so it can be rerun safely after an earlier failure.

## Deployment prerequisites (Dev first)

1. **Back up** `sqldb-wabisabi-pm-dev`; verify you can restore it.
2. Check PR tests and execute `npm run check` and `npm run build` locally.
3. Inspect your App Service's current Microsoft Entra authentication
   configuration and identify your existing Entra object ID (not client ID,
   not email). This was formerly in `ALLOWED_PRINCIPAL_IDS`.
4. Configure App Service environment variables before app deployment:
   - `APP_AUTH_MODE=azure` (existing)
   - `BOOTSTRAP_OWNER_PRINCIPAL_ID=<your existing Entra object ID>`
   - Maintain `AZURE_SQL_SERVER`, `AZURE_SQL_DATABASE`, managed identity,
     and existing database permissions.
5. Run `sql/004_workspaces_access.sql` against Dev using your **migration
   identity**, not the application's runtime identity. It creates Workspace,
   AppUser, UserIdentity, WorkspaceMember, PropertyAccess, and associates
   all legacy properties with one WorkspaceId.
6. Verify the legacy Workspace exists and **zero** properties have
   `WorkspaceId IS NULL`. Run the migration before deploying the new app.
   It does not remove or rename existing property IDs, mortgages or values.
7. Deploy feature branch into a controlled Dev slot/environment via the
   existing review/manual-approval process. The new app requires migration
   004. Sign in with the exact Microsoft account configured in step 4.
8. Confirm the existing three properties, valuation history, portfolio
   totals, maintenance tasks and mortgage data all appear unchanged.
   Open **Users & access** and verify your role is Owner.
9. Run the negative access tests below. **Do not invite a friend until
   these pass.**

### Google provider setup (Option A)

Microsoft documents two relevant App Service behaviors:
- The provider sign-in URLs are `/.auth/login/aad` and
  `/.auth/login/google`.
- To show a provider-choice page, App Service must allow unauthenticated
  requests while **the app explicitly guards every private page and API**.
  Authentication remains enabled. Test this in Dev before exposing the URL.
  The server requires a consistent Base64 Easy Auth principal claims header as
  a second check; only the trusted App Service edge can establish identity.

Use the **actual App Service default domain** from Azure Portal, not a guessed
URL. In Google Cloud Console, create an OAuth web client:

- Authorized JavaScript origin: `https://<your-actual-app-host>`
- Authorized redirect: `https://<your-actual-app-host>/.auth/login/google/callback`

Then in **Azure Portal → App Service → Settings → Authentication** add the
Google provider, supplying the Google client ID and client secret via Azure's
provider settings. **Never commit the secret**. Keep existing Entra configured.
App Service uses an app setting named `GOOGLE_PROVIDER_AUTHENTICATION_SECRET`
for the Google secret. Consider Key Vault references for sensitive settings.

After validating server-side deny-by-default behavior, select **Allow
unauthenticated access** in Authentication settings so users can see
`/signin`. This setting does **not** mean app data should be public:
`/signin`, `/account`, `/unauthorized` and static assets are intentionally
reachable; all portfolio pages and APIs must enforce workspace membership.
Do not disable the App Service Authentication feature itself.

Official docs:
- https://learn.microsoft.com/en-us/azure/app-service/overview-authentication-authorization
- https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-google
- https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-customize-sign-in-out
- https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-user-identities

### Onboarding a second workspace

1. Your friend signs in using `/signin` with Google (or Entra).
2. Because they have no workspace, they reach `/unauthorized`; from
   `/account` they copy their **Provider + Identity code**.
3. You open **Users & access → Create separate workspace**, enter a
   workspace name and their provider/code, and create it.
4. They refresh/re-sign in. Their workspace begins with **zero properties**.
   They can create their own properties and manage their own members.
5. Confirm your own portfolio does not include theirs and your friend's
   portfolio does not include yours.

For users sharing **one** workspace, the owner uses **Add workspace member**,
chooses Editor or Viewer, and selects All or Selected-property access.
Changing or revoking membership takes effect on the next request.

## Required isolation acceptance tests

Use two **real, independently authenticated** browser profiles, one for
the existing owner and one for the new Google user.

- [ ] Attempt to supply forged `X-MS-CLIENT-PRINCIPAL-*` headers from a browser/curl request. Confirm App Service strips or rejects untrusted identity headers and no unauthorized data is exposed.
- [ ] An unapproved Google user cannot access `/`, `/maintenance`,
      `/properties/<id>` or API data.
- [ ] An unapproved Google user can view only their provider and identity code.
- [ ] An authorized user sees only their own workspace's properties,
      portfolio financial totals, equity forecast and maintenance tasks.
- [ ] Copy a real PropertyId from workspace A into workspace B's URLs and
      API calls: GET returns 404 or 401/403 with **no private payload**.
- [ ] Attempt property PATCH, maintenance POST/PATCH, mortgage POST/PATCH,
      valuation POST/PATCH/DELETE against another workspace's PropertyId.
      No unauthorized update must occur.
- [ ] Selected-property Editor cannot access an unselected property, even
      by a direct API request; Viewer cannot create or edit records.
- [ ] Owner can grant/revoke access; revoked user cannot access any data
      after the next request or reload.
- [ ] Platform admin may see workspace names, **not** another workspace's
      property records or financial information.
- [ ] Test both providers: sign-in, logout, return visit and session expiry.
- [ ] Test mobile Safari and desktop Chrome after the sign-in configuration.
- [ ] Confirm `npm run check`, `npm run build` and Azure CI pass.
- [ ] Review app/SQL logs for unexpected authentication failures,
      cross-tenant records, and SQL migration errors.

## Local development

`DEV_AUTH_BYPASS=true` works only when `NODE_ENV=development`.
After migration, also set
`DEV_AUTH_SUBJECT=<your bootstrap owner's Entra object ID>` and
`BOOTSTRAP_OWNER_PRINCIPAL_ID=<same object ID>` when connecting to a
development database. The generic `local-owner` identity **cannot** seize
the legacy workspace by opening localhost. Never configure local bypass on
App Service.

## Rollback warning

Before a friend enters data, restoring the prior deployment may be possible
after validating compatibility with the new nullable WorkspaceId column.
**Once multiple workspaces contain data, never roll back to the old
single-user application:** its property and finance queries do not enforce
workspace boundaries and could expose other users' information. Roll back
to a known tenant-aware version or restore a pre-sharing backup instead.

## Still out of scope

Automated email invites, multiple workspaces for one account, self-service
user linking across Microsoft/Google, row-level security at Azure SQL,
audit history of administrative changes, and additional provider types.
These would be subsequent hardening/features, not prerequisites for proving
two-workspace isolation in Dev.
