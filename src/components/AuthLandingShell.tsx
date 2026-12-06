import Image from 'next/image';
import type { ReactNode } from 'react';

export default function AuthLandingShell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-landing">
      <section className="auth-glass" aria-label="WabiSabi account access">
        <div className="auth-brand">
          <Image className="auth-fir" src="/fir-mark.svg" alt="" width={74} height={74} />
          <div className="auth-brand-divider" aria-hidden="true" />
          <div>
            <span className="auth-brand-name">wabi sabi</span>
            <span className="auth-brand-subtitle">PROPERTY MANAGEMENT</span>
          </div>
        </div>
        {children}
      </section>
    </main>
  );
}

function MicrosoftMark() {
  return (
    <span className="auth-microsoft-mark" aria-hidden="true">
      <i /><i /><i /><i />
    </span>
  );
}

function GoogleMark() {
  return <span className="auth-google-mark" aria-hidden="true">G</span>;
}

export function AuthProviderLinks() {
  return (
    <div className="auth-provider-links">
      <a href="/.auth/login/aad?post_login_redirect_uri=/" className="auth-provider auth-provider-microsoft">
        <MicrosoftMark /><span>Continue with Microsoft</span>
      </a>
      <a href="/.auth/login/google?post_login_redirect_uri=/" className="auth-provider auth-provider-google">
        <GoogleMark /><span>Continue with Google</span>
      </a>
    </div>
  );
}
