import crypto from 'node:crypto';
import { safeEqualStrings } from './security.js';

export const CONFIRM_TOKEN_TTL_SECONDS = 24 * 60 * 60; // 24 hours
export const UNSUBSCRIBE_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Creates a signed, expiring, single-use token and its SHA-256 hash for DB storage.
 */
export function createSignedToken({ purpose, signupId, ttlSeconds, secret, nowMs = Date.now() }) {
  if (!purpose || !signupId || !secret) {
    throw new Error('Missing required parameters for token creation.');
  }
  const expSeconds = Math.floor(nowMs / 1000) + ttlSeconds;
  const payload = {
    p: purpose,
    sid: signupId,
    exp: expSeconds,
    jti: crypto.randomBytes(16).toString('hex')
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  const token = `${encodedPayload}.${signature}`;

  return {
    token,
    tokenHash: hashToken(token),
    expiresAtIso: new Date(expSeconds * 1000).toISOString()
  };
}

/**
 * Verifies token syntax, HMAC signature, purpose, and expiration using constant-time comparison.
 */
export function verifySignedToken(token, { expectedPurpose, secret, nowMs = Date.now() }) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 512) {
    return { valid: false, reason: 'malformed' };
  }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'malformed' };
  }

  const [encodedPayload, providedSignature] = parts;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  if (!safeEqualStrings(providedSignature, expectedSignature)) {
    return { valid: false, reason: 'tampered' };
  }

  let payload;
  try {
    const decoded = Buffer.from(encodedPayload, 'base64url').toString('utf8');
    payload = JSON.parse(decoded);
  } catch {
    return { valid: false, reason: 'malformed' };
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    payload.p !== expectedPurpose ||
    typeof payload.sid !== 'string' ||
    typeof payload.exp !== 'number'
  ) {
    return { valid: false, reason: 'invalid_claims' };
  }

  if (payload.exp * 1000 <= nowMs) {
    return { valid: false, reason: 'expired' };
  }

  return {
    valid: true,
    signupId: payload.sid,
    tokenHash: hashToken(token),
    expiresAtMs: payload.exp * 1000
  };
}

export function compareTokenHashes(storedHash, presentedHash) {
  if (typeof storedHash !== 'string' || typeof presentedHash !== 'string') {
    return false;
  }
  if (storedHash.length !== 64 || presentedHash.length !== 64) {
    return false;
  }
  return safeEqualStrings(storedHash, presentedHash);
}
