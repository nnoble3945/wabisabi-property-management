import Link from 'next/link';
import AuthLandingShell, { AuthProviderLinks } from '@/components/AuthLandingShell';

export default function SignInPage() {
  return (
    <AuthLandingShell>
      <div className="auth-content">
        <h1>Manage your properties with clarity</h1>
        <p className="auth-lead">
          Track your properties and maintenance, with financial reporting and documents to follow.
        </p>
        <AuthProviderLinks />
        <Link className="auth-assistance" href="/request-access">Request access</Link>
      </div>
    </AuthLandingShell>
  );
}
