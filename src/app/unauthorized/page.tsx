import Link from 'next/link';
import { getSessionIdentity } from '@/lib/auth';
export const dynamic='force-dynamic';

export default async function Unauthorized() {
  const identity=await getSessionIdentity();
  return (
    <main className="center-panel">
      <section className="panel">
        <h1>Workspace access required</h1>
        <p>{identity
          ? 'Your account is signed in, but it has not been granted access to a workspace.'
          : 'Sign in with an account that has access to a WabiSabi workspace.'}</p>
        {identity ? <p><Link href="/account">View your identity code</Link> to request access from a workspace owner.</p>
          : <p><Link href="/signin">Sign in with Microsoft or Google</Link></p>}
        {identity && <a href="/.auth/logout?post_logout_redirect_uri=/signin">Sign out</a>}
      </section>
    </main>
  );
}
