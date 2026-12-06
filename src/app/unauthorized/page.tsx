import Link from 'next/link';
import AuthLandingShell, { AuthProviderLinks } from '@/components/AuthLandingShell';
import { getSessionIdentity } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Unauthorized() {
  const identity = await getSessionIdentity();
  return (
    <AuthLandingShell>
      <div className="auth-content auth-access-content">
        <h1>Workspace access required</h1>
        {identity ? (
          <>
            <p className="auth-lead">
              You are signed in, but your account has not been assigned to a workspace.
            </p>
            <Link className="auth-provider auth-provider-microsoft auth-account-action" href="/account">
              View your identity code
            </Link>
            <p className="auth-access-note">
              Share the identity code with your workspace owner to request access.
            </p>
            <a className="auth-assistance" href="/.auth/logout?post_logout_redirect_uri=/signin">
              Sign out
            </a>
          </>
        ) : (
          <>
            <p className="auth-lead">Sign in with an account that has access to a workspace.</p>
            <AuthProviderLinks />
            <Link className="auth-assistance" href="/request-access">Request access</Link>
          </>
        )}
      </div>
    </AuthLandingShell>
  );
}
