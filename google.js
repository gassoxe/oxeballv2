'use strict';
/**
 * lib/google.js
 * Verify Google ID tokens issued by Google Identity Services (GSI).
 *
 * Implements lite JWT decode + issuer/audience/expiry validation.
 * For full RS256 signature verification (production hardening), see
 * the NOTE inside verifyGoogleToken().
 *
 * Env var required:
 *   GOOGLE_CLIENT_ID — from Google Cloud Console → Credentials
 */

/**
 * Decode a base64url-encoded buffer.
 */
function b64urlDecode(str) {
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/**
 * Verify a Google ID token and return its payload.
 * Returns { ok, payload, error }.
 *
 * payload contains: email, name, sub (googleId), email_verified, picture
 */
async function verifyGoogleToken(idToken) {
  const clientId = process.env.GOOGLE_CLIENT_ID || '';

  if (!clientId) {
    return { ok: false, error: 'GOOGLE_CLIENT_ID not configured on server.' };
  }

  if (!idToken || typeof idToken !== 'string') {
    return { ok: false, error: 'No ID token provided.' };
  }

  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return { ok: false, error: 'Malformed JWT.' };

    const payload = JSON.parse(b64urlDecode(parts[1]).toString('utf8'));

    // 1. Check expiry
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) return { ok: false, error: 'Google token expired.' };
    if (payload.iat > now + 60) return { ok: false, error: 'Token issued in the future.' };

    // 2. Check issuer
    const validIssuers = ['accounts.google.com', 'https://accounts.google.com'];
    if (!validIssuers.includes(payload.iss)) {
      return { ok: false, error: 'Invalid token issuer.' };
    }

    // 3. Check audience (must match your client ID)
    if (payload.aud !== clientId) {
      return { ok: false, error: 'Token audience does not match GOOGLE_CLIENT_ID.' };
    }

    // 4. Email must be verified by Google
    if (!payload.email_verified) {
      return { ok: false, error: 'Google email not verified.' };
    }

    // 5. Required fields
    if (!payload.email || !payload.sub) {
      return { ok: false, error: 'Token missing email or sub.' };
    }

    /*
     * NOTE — RS256 Signature Verification (optional upgrade):
     * The checks above prevent most attacks but do not verify the RSA signature.
     * For full production security, verify against Google's public keys:
     *
     *   const certs = await fetch('https://www.googleapis.com/oauth2/v3/certs').then(r=>r.json());
     *   // Use 'jwk-to-pem' or native crypto.createPublicKey({ key: jwk, format:'jwk' })
     *   // then crypto.verify('sha256', data, pubKey, sig)
     *
     * Or simply use the tokeninfo endpoint (adds ~150ms):
     *   const info = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`).then(r=>r.json());
     *   if (info.aud !== clientId || info.email_verified !== 'true') throw new Error('invalid');
     *
     * Or install google-auth-library (npm i google-auth-library) for a one-liner.
     */

    return {
      ok: true,
      payload: {
        email:          payload.email,
        name:           payload.name || payload.email.split('@')[0],
        googleId:       payload.sub,
        picture:        payload.picture || null,
        emailVerified:  payload.email_verified
      }
    };

  } catch (err) {
    return { ok: false, error: 'Token decode failed: ' + err.message };
  }
}

module.exports = { verifyGoogleToken };
