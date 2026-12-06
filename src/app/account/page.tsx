import Link from 'next/link';
import { getSessionIdentity } from '@/lib/auth';
export const dynamic='force-dynamic';
export default async function AccountPage() {
  const identity=await getSessionIdentity();
  return (
    <main className="center-panel">
      <section className="panel account-panel">
        <h1>Account</h1>
        {identity ? (
          <>
            <p>Share your provider and identity code with the person managing your workspace. They can grant access to your account.</p>
            <dl className="account-identity">
              <div><dt>Provider</dt><dd>{identity.provider === 'aad'?'Microsoft':identity.provider === 'google'?'Google':'Local development'}</dd></div>
              <div><dt>Identity code</dt><dd><code>{identity.subject}</code></dd></div>
            </dl>
            <p>Identity codes are not passwords. Access is granted by the workspace owner; your email address does not authorize access.</p>
            <a href="/.auth/logout?post_logout_redirect_uri=/signin">Sign out</a>
          </>
        ) : <><p>You are not signed in yet.</p><Link href="/signin">Sign in</Link></>}
        <Link href="/">Portfolio</Link>
      </section>
    </main>
  );
}
