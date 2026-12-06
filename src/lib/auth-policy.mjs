const ENTRA_OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @param {string | undefined} nodeEnv
 * @param {string | undefined} bypassFlag
 * @returns {boolean}
 */
export function isLocalDevelopmentBypassEnabled(nodeEnv, bypassFlag) {
  return nodeEnv === 'development' && bypassFlag === 'true';
}

/**
 * @param {{
 *   authMode: string | undefined,
 *   siteName: string | undefined,
 *   principalId: string | null | undefined,
 *   allowedPrincipalIds: string | undefined
 * }} input
 * @returns {boolean}
 */
export function isAllowedAzurePrincipal({ authMode, siteName, principalId, allowedPrincipalIds }) {
  if (authMode !== 'azure' || !siteName?.trim() || typeof principalId !== 'string') {
    return false;
  }

  const normalizedPrincipal = principalId.trim().toLowerCase();
  if (!ENTRA_OBJECT_ID.test(normalizedPrincipal)) return false;

  return (allowedPrincipalIds ?? '')
    .split(',')
    .some((id) => id.trim().toLowerCase() === normalizedPrincipal);
}

/**
 * Trust these identity headers only behind Azure App Service Easy Auth.
 * The subject is the provider's immutable user identifier, NEVER the email.
 * @param {{authMode?:string,siteName?:string,provider?:string|null,subject?:string|null,name?:string|null}} data
 * @returns {{provider:'aad'|'google',subject:string,name:string}|null}
 */
export function appServiceIdentity({authMode,siteName,provider,subject,name}) {
  if (authMode !== 'azure' || !siteName?.trim()) return null;
  if (provider !== 'aad' && provider !== 'google') return null;
  if (typeof subject !== 'string' || !subject.trim() || subject.length > 250) return null;
  const normalized = subject.trim();
  if (provider === 'aad' && !ENTRA_OBJECT_ID.test(normalized)) return null;
  // Google's provider subject is opaque, and must not be parsed as an email.
  return {provider,subject:provider === 'aad' ? normalized.toLowerCase() : normalized,
    name:typeof name === 'string' && name.trim() ? name.trim().slice(0,150) : 'WabiSabi user'};
}

/** Bootstrap only one explicitly configured Entra object ID. */
export function isBootstrapOwner(identity, configuredSubject) {
  return Boolean(identity && identity.provider === 'aad' &&
    configuredSubject && ENTRA_OBJECT_ID.test(configuredSubject.trim()) &&
    identity.subject === configuredSubject.trim().toLowerCase());
}

/**
 * A second consistency check on proxy-injected Azure Easy Auth headers.
 * This header is not independently signed; App Service must still be the
 * trusted edge that strips client-supplied X-MS-CLIENT-PRINCIPAL-* headers.
 *
 * @param {string|null} encoded
 * @param {'aad'|'google'} provider
 */
export function matchesEasyAuthPrincipal(encoded,provider) {
  if(typeof encoded!=='string' || !encoded.length || encoded.length>65536) return false;
  try {
    const principal=JSON.parse(Buffer.from(encoded,'base64').toString('utf8'));
    return principal !== null && typeof principal==='object' &&
      principal.auth_typ===provider && Array.isArray(principal.claims);
  }catch{return false;}
}
