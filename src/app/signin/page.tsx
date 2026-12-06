import Link from 'next/link';
export default function SignInPage() {
  return (
    <main className="center-panel">
      <section className="panel sign-in-panel">
        <h1>Sign in to WabiSabi</h1>
        <p>Use the Microsoft or Google account that was granted access to a workspace.</p>
        <div className="sign-in-actions">
          <a className="primary-button sign-in-link" href="/.auth/login/aad?post_login_redirect_uri=/">Continue with Microsoft</a>
          <a className="primary-button sign-in-link" href="/.auth/login/google?post_login_redirect_uri=/">Continue with Google</a>
        </div>
        <p>New here? Sign in first, then share your identity code with the workspace owner.</p>
        <Link href="/account">View identity code</Link>
      </section>
    </main>
  );
}
