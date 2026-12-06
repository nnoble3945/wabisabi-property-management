import Link from 'next/link';
import AuthLandingShell, { AuthProviderLinks } from '@/components/AuthLandingShell';
import { getSessionIdentity } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function RequestAccessPage() {
  const identity = await getSessionIdentity();
  return (
    <AuthLandingShell>
      <div className="auth-content auth-access-content">
        <h1>Request workspace access</h1>
        {identity ? (
          <>
            <p className="auth-lead">
              Share the following identity code with the person who manages your workspace.
              They can add your account under Users &amp; access.
            </p>
            <dl className="auth-identity-details">
              <div>
                <dt>Provider</dt>
                <dd>{identity.provider === 'aad' ? 'Microsoft' : identity.provider === 'google' ? 'Google' : 'Local development'}</dd>
              </div>
              <div><dt>Identity code</dt><dd><code>{identity.subject}</code></dd></div>
            </dl>
            <p className="auth-access-note">
              This does not send an invitation. The workspace owner must approve access.
            </p>
            <Link className="auth-assistance" href="/account">Account settings</Link>
          </>
        ) : (
          <>
            <p className="auth-lead">
              Sign in with Microsoft or Google first. You will receive an identity code
              to share with the workspace owner.
            </p>
            <AuthProviderLinks />
            <Link className="auth-assistance" href="/signin">Back to sign in</Link>
          </>
        )}
      </div>
    </AuthLandingShell>
  );
}
