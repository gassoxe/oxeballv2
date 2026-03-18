// OXE BALL — API Client v2
// Auto-detects server URL. No config needed.

const API = (() => {
  const BASE = window.location.origin;
  let tok = sessionStorage.getItem('oxe_token') || '';

  const setToken   = t  => { tok = t; sessionStorage.setItem('oxe_token', t); };
  const clearToken = () => { tok = '';  sessionStorage.removeItem('oxe_token'); };
  const hasToken   = () => !!tok;
  const hdrs       = () => ({ 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok });

  const get  = p      => fetch(BASE + p, { headers: hdrs() }).then(r => r.json());
  const post = (p, b) => fetch(BASE + p, { method: 'POST',   headers: hdrs(), body: JSON.stringify(b) }).then(r => r.json());
  const del  = p      => fetch(BASE + p, { method: 'DELETE', headers: hdrs() }).then(r => r.json());

  return {
    setToken, clearToken, hasToken, getToken: () => tok,
    post, get, // exposed for custom calls

    // Auth
    sendCode:     (email, pw, username, refCode) => post('/api/auth/send-code',    { email, password: pw, username, refCode }),
    verifyCode:   (email, code)                  => post('/api/auth/verify-code',  { email, code }),
    resendCode:   (email)                        => post('/api/auth/resend-code',  { email }),
    login:        (email, pw)                    => post('/api/auth/login',        { email, password: pw }),
    googleAuth:   (refCode, displayName)         => post('/api/auth/google',       { refCode, displayName }),

    // Player
    me:           ()                  => get('/api/me'),
    setBalance:   (balance, addGame)  => post('/api/me/balance',      { balance, addGame }),
    referral:     ()                  => get('/api/referral'),
    withdraw:     (address, oxeAmt)   => post('/api/withdraw',        { address, oxeAmount: oxeAmt }),
    verifyDeposit:(txHash)            => post('/api/deposit/verify',  { txHash }),

    // Config (public)
    config:       ()                  => get('/api/config'),

    // Admin
    adminLogin:       pw         => post('/api/admin/login',                { password: pw }),
    adminUsers:       ()         => get('/api/admin/users'),
    adminConfig:      ()         => get('/api/admin/config'),
    adminSaveConfig:  cfg        => post('/api/admin/config',               cfg),
    adminWithdrawals: ()         => get('/api/admin/withdrawals'),
    adminUpdateWd:    (id,st,note)=>post('/api/admin/withdrawals/update',   { id, status: st, note }),
    adminDeposits:    ()         => get('/api/admin/deposits'),
    adminReferrals:   ()         => get('/api/admin/referrals'),
    adminDeleted:     ()         => get('/api/admin/deleted'),
    adminBan:         (uid, ban) => post('/api/admin/users/ban',            { uid, ban }),
    adminDelete:      uid        => del('/api/admin/users/' + uid),
  };
})();
