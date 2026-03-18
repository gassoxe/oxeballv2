'use strict';
/**
 * lib/auth.js
 * JWT token creation/verification, password hashing, auth middleware.
 * Uses only Node.js built-ins — no npm packages required.
 */
const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_replace_in_production';
const TOKEN_TTL  = 7 * 24 * 60 * 60; // 7 days in seconds

if (!process.env.JWT_SECRET) {
  console.warn('⚠  JWT_SECRET not set — using insecure default. Set it in Railway env vars.');
}

// ── Password hashing (PBKDF2 — built-in, secure) ─────────────────────────────

/**
 * Hash a password. Returns "salt:hash" string.
 * @param {string} password
 * @returns {string}
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100_000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Verify a password against a stored hash.
 * @param {string} password   - plaintext attempt
 * @param {string} stored     - "salt:hash" from DB
 * @returns {boolean}
 */
function verifyPassword(password, stored) {
  try {
    const [salt, hash] = stored.split(':');
    const attempt = crypto.pbkdf2Sync(password, salt, 100_000, 64, 'sha512').toString('hex');
    return crypto.timingSafeEqual(Buffer.from(attempt), Buffer.from(hash));
  } catch {
    return false;
  }
}

// ── JWT (manual HS256 — no jsonwebtoken package needed) ──────────────────────

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function b64urlDecode(str) {
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

/**
 * Create a signed JWT.
 * @param {{ uid, email, username, role }} payload
 * @returns {string}
 */
function signJWT(payload) {
  const header  = b64url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body    = b64url(Buffer.from(JSON.stringify({
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL
  })));
  const sig = b64url(crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

/**
 * Verify and decode a JWT.
 * @param {string} token
 * @returns {{ uid, email, username, role, exp, iat } | null}
 */
function verifyJWT(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = b64url(crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest());
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(b64urlDecode(body).toString('utf8'));
    if (payload.exp < Math.floor(Date.now() / 1000)) return null; // expired
    return payload;
  } catch {
    return null;
  }
}

/**
 * Express-style middleware: require a valid JWT.
 * Attaches decoded payload to req.user.
 */
function requireAuth(req, res, next) {
  const header = req.headers['authorization'] || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return sendJson(res, { error: 'Unauthorized' }, 401);
  const payload = verifyJWT(token);
  if (!payload) return sendJson(res, { error: 'Invalid or expired token' }, 401);
  req.user = payload;
  next();
}

/**
 * Middleware: require admin role.
 */
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return sendJson(res, { error: 'Forbidden' }, 403);
    next();
  });
}

// Small helper used inside this module only
function sendJson(res, data, status) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

// ── Validation helpers ───────────────────────────────────────────────────────

function validEmail(e)    { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e)); }
function validUsername(u) { return typeof u === 'string' && u.trim().length >= 3 && u.trim().length <= 30; }
function validPassword(p) { return typeof p === 'string' && p.length >= 6; }

// ── Unique ID generator ──────────────────────────────────────────────────────
function newUid(prefix) {
  return (prefix || 'U') + Date.now() + crypto.randomBytes(4).toString('hex');
}

module.exports = {
  hashPassword, verifyPassword,
  signJWT, verifyJWT,
  requireAuth, requireAdmin,
  validEmail, validUsername, validPassword,
  newUid
};
