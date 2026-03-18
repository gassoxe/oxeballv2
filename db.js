'use strict';
/**
 * lib/db.js
 * Simple flat-file JSON database.
 * Drop-in replace later with MongoDB/PostgreSQL by swapping this file only.
 */
const fs   = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });

function filePath(name) {
  return path.join(DATA, name + '.json');
}

/** Read a collection. Returns the stored object/array, or a default. */
function read(name, defaultVal) {
  try {
    return JSON.parse(fs.readFileSync(filePath(name), 'utf8'));
  } catch {
    return defaultVal !== undefined ? defaultVal : null;
  }
}

/** Write a collection to disk atomically. */
function write(name, data) {
  const tmp = filePath(name) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, filePath(name));
}

// ── Seed default data on first run ───────────────────────────────────────────
if (!read('users'))    write('users',    { byEmail: {}, byWallet: {} });
if (!read('refs'))     write('refs',     { codes: {} });
if (!read('nonces'))   write('nonces',   {});
if (!read('sessions')) write('sessions', {});
if (!read('txlog'))    write('txlog',    { deposits: [], withdrawals: [], deletedUsers: [] });
if (!read('config'))   write('config',   {
  rate:    20,
  minBet:  10,
  maxBet:  100000,
  winPct:  10,
  trialOxe: 200
});

module.exports = { read, write };
