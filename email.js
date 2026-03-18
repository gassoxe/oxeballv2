'use strict';
/**
 * lib/email.js
 * Sends emails via Resend API (preferred) or SMTP (fallback).
 * In dev mode (no credentials), prints code to console.
 *
 * Configure via env vars:
 *   RESEND_API_KEY   — from resend.com (free 3000/month)
 *   OR
 *   SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM
 */
const https = require('https');
const crypto = require('crypto');

// ── 6-digit OTP generator ────────────────────────────────────────────────────
function generateCode() {
  return String(100000 + Math.floor(Math.random() * 900000));
}

// ── In-memory pending verifications ─────────────────────────────────────────
// { email → { code, exp, attempts, data } }
const pending = {};

const CODE_TTL_MS   = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS  = 5;

function storePending(email, code, extraData) {
  pending[email] = {
    code,
    exp:      Date.now() + CODE_TTL_MS,
    attempts: 0,
    data:     extraData || {}
  };
}

function getPending(email) {
  const p = pending[email];
  if (!p) return null;
  if (Date.now() > p.exp) { delete pending[email]; return null; }
  return p;
}

function deletePending(email) {
  delete pending[email];
}

/**
 * Verify a submitted code.
 * Returns { ok, error }
 */
function checkCode(email, submitted) {
  const p = getPending(email);
  if (!p) return { ok: false, error: 'No pending verification. Please register again.' };
  p.attempts++;
  if (p.attempts > MAX_ATTEMPTS) {
    deletePending(email);
    return { ok: false, error: 'Too many attempts. Please register again.' };
  }
  if (String(submitted).trim() !== p.code) {
    return { ok: false, error: 'Wrong code. ' + (MAX_ATTEMPTS - p.attempts + 1) + ' attempts left.' };
  }
  return { ok: true, data: p.data };
}

// ── Email sending ─────────────────────────────────────────────────────────────

/**
 * Send an email.
 * Returns { ok: true } or { ok: false, error: string }.
 */
async function sendEmail(to, subject, html) {
  const resendKey = process.env.RESEND_API_KEY || '';
  if (resendKey) return _sendViaResend(to, subject, html, resendKey);

  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  if (smtpUser && smtpPass) return _sendViaSMTP(to, subject, html);

  // Dev mode — print to console
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║  📧  DEV MODE EMAIL                  ║');
  console.log(`║  To: ${to.padEnd(34)}║`);
  console.log(`║  Subject: ${subject.slice(0, 29).padEnd(29)}║`);
  console.log('╚══════════════════════════════════════╝');
  return { ok: true, dev: true };
}

// ── Resend (HTTPS, no npm) ────────────────────────────────────────────────────
function _sendViaResend(to, subject, html, key) {
  return new Promise(resolve => {
    const payload = Buffer.from(JSON.stringify({
      from: process.env.SMTP_FROM || 'OXE BALL <onboarding@resend.dev>',
      to:   [to],
      subject,
      html
    }));
    const req = https.request({
      hostname: 'api.resend.com',
      path:     '/emails',
      method:   'POST',
      headers:  {
        'Authorization': 'Bearer ' + key,
        'Content-Type':  'application/json',
        'Content-Length': payload.length
      }
    }, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          console.log('📧 Sent to', to, '(Resend)');
          resolve({ ok: true });
        } else {
          console.error('Resend error', res.statusCode, body);
          resolve({ ok: false, error: 'Email service error: ' + res.statusCode });
        }
      });
    });
    req.on('error', e => { console.error('Resend network error:', e.message); resolve({ ok: false, error: e.message }); });
    req.setTimeout(12000, () => { req.destroy(); resolve({ ok: false, error: 'Email timeout' }); });
    req.end(payload);
  });
}

// ── SMTP (STARTTLS, no npm) ───────────────────────────────────────────────────
function _sendViaSMTP(to, subject, html) {
  return new Promise(resolve => {
    const net = require('net');
    const tls = require('tls');
    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const port = parseInt(process.env.SMTP_PORT || '587');
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const from = process.env.SMTP_FROM || user;
    const b64  = s => Buffer.from(s).toString('base64');
    const CRLF = '\r\n';

    const msgLines = [
      `From: ${from}`, `To: ${to}`, `Subject: ${subject}`,
      'MIME-Version: 1.0', 'Content-Type: text/html; charset=UTF-8', '', html
    ];
    const message = msgLines.join(CRLF);

    let sock, upgraded = false, step = 0;

    const cmds = [
      () => sock.write('EHLO oxeball' + CRLF),
      () => sock.write('AUTH LOGIN' + CRLF),
      () => sock.write(b64(user) + CRLF),
      () => sock.write(b64(pass) + CRLF),
      () => sock.write(`MAIL FROM:<${user}>${CRLF}`),
      () => sock.write(`RCPT TO:<${to}>${CRLF}`),
      () => sock.write('DATA' + CRLF),
      () => sock.write(message + CRLF + '.' + CRLF),
      () => { sock.write('QUIT' + CRLF); sock.destroy(); resolve({ ok: true }); console.log('📧 Sent to', to, '(SMTP)'); }
    ];

    function advance(data) {
      if (data && (data.includes('535') || data.includes('550') || data.includes('554'))) {
        console.error('SMTP error:', data.slice(0, 100));
        sock.destroy();
        resolve({ ok: false, error: 'SMTP auth/delivery error' });
        return;
      }
      if (step < cmds.length) cmds[step++]();
    }

    const raw = net.connect({ host, port }, () => {
      if (port === 465) {
        // SSL straight away — upgrade immediately
      }
    });

    raw.once('data', () => {
      raw.write('STARTTLS' + CRLF);
      raw.once('data', d => {
        if (d.toString().includes('220')) {
          sock = tls.connect({ socket: raw, host }, () => {
            upgraded = true;
            sock.on('data', d => advance(d.toString()));
            advance();
          });
        } else { advance(); }
      });
    });

    raw.on('error', e => { console.error('SMTP error:', e.message); resolve({ ok: false, error: e.message }); });
    raw.setTimeout(15000, () => { raw.destroy(); resolve({ ok: false, error: 'SMTP timeout' }); });
  });
}

// ── Email templates ───────────────────────────────────────────────────────────

function codeEmailHtml(username, code) {
  return `<!DOCTYPE html>
<html><body style="margin:0;background:#07070f;font-family:'Segoe UI',sans-serif;">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
  <h1 style="color:#00d4ff;font-size:24px;letter-spacing:4px;text-align:center;margin:0 0 4px">
    OXE<span style="color:#cc44ff">●</span>BALL
  </h1>
  <p style="color:#3344aa;font-size:10px;text-align:center;letter-spacing:2px;margin:0 0 28px">CRYPTO PLINKO</p>
  <div style="background:#0a0a1e;border:1px solid #2a2a55;border-radius:16px;padding:28px">
    <p style="color:#aabbcc;font-size:15px;margin:0 0 6px">Hi <b style="color:#fff">${username}</b>,</p>
    <p style="color:#6677aa;font-size:13px;margin:0 0 22px">Your OXE BALL verification code:</p>
    <div style="background:#04040e;border:2px solid #9933ff;border-radius:12px;padding:20px;text-align:center;margin:0 0 22px">
      <div style="font-size:42px;font-weight:900;letter-spacing:12px;color:#cc44ff;font-family:monospace">${code}</div>
      <div style="color:#3344aa;font-size:11px;margin-top:6px">Expires in 10 minutes</div>
    </div>
    <p style="color:#6677aa;font-size:12px;margin:0">Didn't request this? Ignore this email.</p>
  </div>
  <p style="color:#1a1a44;font-size:10px;text-align:center;margin:20px 0 0">© OXE BALL</p>
</div></body></html>`;
}

module.exports = {
  generateCode, storePending, getPending, deletePending, checkCode,
  sendEmail, codeEmailHtml
};
