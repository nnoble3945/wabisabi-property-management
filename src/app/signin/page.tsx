import Link from 'next/link';
import AuthLandingShell, { AuthProviderLinks } from '@/components/AuthLandingShell';

export default function SignInPage() {
  return (
    <AuthLandingShell>
      <div className="auth-content">
        <h1>Manage your properties with clarity</h1>
        <AuthProviderLinks />
        <Link className="auth-assistance" href="/request-access">Request access</Link>
      </div>
    </AuthLandingShell>
  );
}
