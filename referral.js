'use strict';
/**
 * lib/referral.js
 * Referral code generation, validation, and reward distribution.
 */
const crypto = require('crypto');
const db     = require('./db');

const REFERRAL_REWARD = parseInt(process.env.REFERRAL_REWARD_OXE || '15', 10);

/**
 * Generate a unique referral code for a user.
 * Format: OXE + 5 alphanumeric chars  (e.g. OXEA3F9B)
 */
function generateCode(uid) {
  const hash = crypto.createHash('sha256').update(uid).digest('hex');
  return 'OXE' + hash.slice(0, 5).toUpperCase();
}

/**
 * Register a new user's referral code in the DB.
 * Called once when a new account is created.
 */
function registerCode(uid, email) {
  const refs = db.read('refs') || { codes: {} };
  const code = generateCode(uid);
  if (!refs.codes[code]) {
    refs.codes[code] = { uid, email, count: 0, earned: 0, referrals: [] };
    db.write('refs', refs);
  }
  return code;
}

/**
 * Process a referral: reward referrer, link new user.
 * @param {string} newUid   - the newly registered user
 * @param {string} refCode  - the code they used
 * @returns {number}        - bonus OXE given to new user (or 0)
 */
function processReferral(newUid, refCode) {
  if (!refCode) return 0;
  const refs = db.read('refs') || { codes: {} };
  const ref  = refs.codes[refCode.toUpperCase()];
  if (!ref) return 0;
  if (ref.referrals.includes(newUid)) return 0; // already rewarded

  // Credit referrer
  ref.count++;
  ref.earned += REFERRAL_REWARD;
  ref.referrals.push(newUid);

  // Credit referrer's balance in users DB
  const users = db.read('users') || { byEmail: {}, byWallet: {} };
  const referrer = Object.values(users.byEmail).find(u => u.uid === ref.uid);
  if (referrer) {
    referrer.balance = (referrer.balance || 0) + REFERRAL_REWARD;
  }

  db.write('refs', refs);
  db.write('users', users);

  console.log(`🎁 Referral: ${ref.uid} earned ${REFERRAL_REWARD} OXE for referring ${newUid}`);
  return REFERRAL_REWARD; // bonus for new user too
}

/**
 * Get referral data for a user.
 * @param {string} uid
 * @param {string} host  - e.g. "oxeball.up.railway.app"
 */
function getReferralData(uid, host) {
  const refs = db.read('refs') || { codes: {} };
  const code = generateCode(uid);
  const data = refs.codes[code] || { count: 0, earned: 0, referrals: [] };
  const proto = host.includes('localhost') ? 'http' : 'https';
  const url   = `${proto}://${host}/?ref=${code}`;
  return { code, count: data.count, earned: data.earned, url };
}

module.exports = { generateCode, registerCode, processReferral, getReferralData };
