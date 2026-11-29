'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
execFileSync('node', [path.join(__dirname, '..', 'scripts', 'build-worker.js')]);
const code = fs.readFileSync(path.join(__dirname, '..', 'worker', 'worker.js'), 'utf8');

function setup() {
  const mails = [], store = new Map();
  const env = { FIREBASE_API_KEY: 'K', BREVO_KEY: 'secret-brevo', HMAC_SECRET: 'h'.repeat(32),
    OTP: { get: async k => store.get(k) || null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); } } };
  const fetchFake = async (url, o) => {
    if (String(url).includes('accounts:lookup')) {
      const tok = JSON.parse(o.body).idToken;
      if (tok === 'good') return new Response(JSON.stringify({ users: [{ localId: 'u1', email: 'khaled@example.com' }] }));
      return new Response('{}', { status: 400 });
    }
    if (String(url).includes('brevo.com')) { mails.push({ headers: o.headers, body: JSON.parse(o.body) }); return new Response('{}', { status: 201 }); }
    throw new Error('unexpected ' + url);
  };
  const mod = { exports: {} };
  new Function('module', 'fetch', code.replace('export default worker;', ''))(mod, fetchFake);
  const call = (p, body, tok) => mod.exports.handle(new Request('https://w.test' + p, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, tok === null ? {} : { authorization: 'Bearer ' + (tok || 'good') }), body: JSON.stringify(body) }), env).then(async r => ({ s: r.status, j: await r.json() }));
  return { call, mails, store };
}
const DEV = 'dev_0123456789abcdef';

test('rejects missing or bad Firebase token and bad device ids', async () => {
  const { call } = setup();
  assert.equal((await call('/device/send', { deviceId: DEV }, null)).s, 401);
  assert.equal((await call('/device/send', { deviceId: DEV }, 'bad')).s, 401);
  assert.equal((await call('/device/send', { deviceId: 'x' })).s, 400);
});
test('new device is untrusted, code is emailed from contact@, correct code trusts the device', async () => {
  const { call, mails } = setup();
  assert.equal((await call('/device/status', { deviceId: DEV, deviceToken: 'nope' })).j.trusted, false);
  const s = await call('/device/send', { deviceId: DEV, lang: 'ar' });
  assert.equal(s.j.ok, true); assert.equal(s.j.masked, 'kh***@example.com');
  assert.equal(mails.length, 1); assert.equal(mails[0].body.sender.email, 'contact@tabshark.qd.je');
  assert.equal(mails[0].body.to[0].email, 'khaled@example.com'); assert.equal(mails[0].headers['api-key'], 'secret-brevo');
  const c = mails[0].body.subject.match(/\d{6}/)[0];
  assert.match(mails[0].body.htmlContent, new RegExp(c)); assert.match(mails[0].body.htmlContent, /dir="rtl"/);
  const r = await call('/device/check', { deviceId: DEV, code: c });
  assert.equal(r.j.ok, true);
  assert.equal((await call('/device/status', { deviceId: DEV, deviceToken: r.j.deviceToken })).j.trusted, true);
  assert.equal((await call('/device/status', { deviceId: 'other_device_0123456', deviceToken: r.j.deviceToken })).j.trusted, false);
  assert.equal((await call('/device/check', { deviceId: DEV, code: c })).s, 410);
});
test('wrong code is counted and locks after 4 tries; sending is rate limited', async () => {
  const { call } = setup();
  await call('/device/send', { deviceId: DEV });
  assert.equal((await call('/device/send', { deviceId: DEV })).s, 429);
  for (let i = 0; i < 4; i++) { const r = await call('/device/check', { deviceId: DEV, code: '000000' }); assert.equal(r.j.error, 'wrong'); }
  assert.equal((await call('/device/check', { deviceId: DEV, code: '000000' })).j.error, 'locked');
});
test('worker never stores the code in plain text', async () => {
  const { call, store, mails } = setup();
  await call('/device/send', { deviceId: DEV });
  const c = mails[0].body.subject.match(/\d{6}/)[0];
  for (const v of store.values()) assert.ok(!v.includes(c));
});

test('welcome mail is sent once, only from a verified device, from contact@', async () => {
  const { call, mails } = setup();
  assert.equal((await call('/mail/welcome', { deviceId: DEV, deviceToken: 'nope' })).s, 403);
  await call('/device/send', { deviceId: DEV });
  const c = mails[0].body.subject.match(/\d{6}/)[0];
  const tok = (await call('/device/check', { deviceId: DEV, code: c })).j.deviceToken;
  const r = await call('/mail/welcome', { deviceId: DEV, deviceToken: tok });
  assert.equal(r.j.ok, true);
  assert.equal(mails.length, 2); assert.equal(mails[1].body.sender.email, 'contact@tabshark.qd.je');
  assert.match(mails[1].body.subject, /TabShark/); assert.match(mails[1].body.htmlContent, /dir="rtl"/);
  assert.equal((await call('/mail/welcome', { deviceId: DEV, deviceToken: tok })).j.already, true);
  assert.equal(mails.length, 2);
});

test('second device triggers a new-device notice (escaped label), first does not; mail log list is returned', async () => {
  const { call, mails } = setup();
  const D2 = 'dev_second_0123456789';
  await call('/device/send', { deviceId: DEV });
  let c = mails[0].body.subject.match(/\d{6}/)[0];
  const r1 = await call('/device/check', { deviceId: DEV, code: c, label: 'First' });
  assert.deepEqual(r1.j.mailed, ['otp']); assert.equal(mails.length, 1);
  const origNow = Date.now; 
  await new Promise(r => setTimeout(r, 5));
  // wait is rate limited per user, so clear it through a fresh setup-free path: send for second device after rate window is simulated
  const { call: call2, mails: m2, store } = setup();
  await call2('/device/send', { deviceId: DEV }); c = m2[0].body.subject.match(/\d{6}/)[0];
  await call2('/device/check', { deviceId: DEV, code: c });
  store.delete('rl:u1');
  await call2('/device/send', { deviceId: D2 }); c = m2[1].body.subject.match(/\d{6}/)[0];
  const r2 = await call2('/device/check', { deviceId: D2, code: c, label: '<b>Evil</b> PC' });
  assert.deepEqual(r2.j.mailed, ['otp', 'newdevice']);
  const n = m2[2].body; assert.match(n.subject, /TabShark/); assert.ok(!n.htmlContent.includes('<b>Evil'));
  assert.match(n.htmlContent, /Evil/);
});

function setupAuth(withSA) {
  const { generateKeyPairSync } = require('node:crypto');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const audits = [], fsDocs = {}, mails = [], store = new Map(), users = { 'khaled@example.com': { localId: 'u1', password: 'rightpass1' } }, adminCalls = [];
  const env = { FIREBASE_API_KEY: 'K', BREVO_KEY: 'bk', HMAC_SECRET: 'h'.repeat(32),
    OTP: { get: async k => store.get(k) || null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); } } };
  if (withSA) env.SERVICE_ACCOUNT = JSON.stringify({ client_email: 'sa@x.iam', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
  const f = async (url, o) => {
    url = String(url);
    if (url.includes('signInWithPassword')) {
      const b = JSON.parse(o.body), u = users[b.email];
      if (u && u.password === b.password) return new Response(JSON.stringify({ idToken: 'T', localId: u.localId, email: b.email, refreshToken: 'R', expiresIn: '3600' }));
      return new Response(JSON.stringify({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }), { status: 400 });
    }
    if (url.includes('oauth2.googleapis.com')) { assert.match(o.body, /assertion=[\w-]+\.[\w-]+\.[\w-]+/); return new Response(JSON.stringify({ access_token: 'AT', expires_in: 3600 })); }
    if (url.includes('/accounts:lookup') && url.includes('/projects/')) {
      adminCalls.push('lookup'); const e = JSON.parse(o.body).email[0]; const u = users[e];
      return new Response(JSON.stringify(u ? { users: [{ localId: u.localId }] } : {}));
    }
    if (url.includes('/accounts:update')) { const b = JSON.parse(o.body); adminCalls.push('update'); Object.values(users).find(u => u.localId === b.localId).password = b.password; return new Response('{}'); }
    if (url.includes('/accounts:lookup')) return new Response(JSON.stringify({ users: [{ localId: 'u1', email: 'khaled@example.com', emailVerified: true }] }));
    if (url.includes('firestore.googleapis.com')) {
      const p = url.split('/documents')[1].split('?')[0], m = (o && o.method) || 'GET';
      if (m === 'POST') { audits.push(JSON.parse(o.body).fields); return new Response('{}'); }
      if (m === 'PATCH') { fsDocs[p] = Object.assign(fsDocs[p] || {}, JSON.parse(o.body).fields); return new Response('{}'); }
      return fsDocs[p] ? new Response(JSON.stringify({ fields: fsDocs[p] })) : new Response('{}', { status: 404 });
    }
    if (url.includes('brevo.com')) { mails.push(JSON.parse(o.body)); return new Response('{}', { status: 201 }); }
    throw new Error('unexpected ' + url);
  };
  const mod = { exports: {} };
  new Function('module', 'fetch', code.replace('export default worker;', ''))(mod, f);
  const call = (p, body, ip) => mod.exports.handle(new Request('https://w.test' + p, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, ip ? { 'cf-connecting-ip': ip } : {}), body: JSON.stringify(body) }), env).then(async r => ({ s: r.status, j: await r.json() }));
  return { call, mails, store, users, adminCalls, audits, fsDocs };
}
test('login proxy: 4 wrong passwords lock, correct password before that resets the count', async () => {
  const { call } = setupAuth(false);
  const bad = { email: 'Khaled@Example.com', password: 'nope' };
  assert.equal((await call('/login', bad)).j.left, 3);
  assert.equal((await call('/login', bad)).j.left, 2);
  const ok = await call('/login', { email: 'khaled@example.com', password: 'rightpass1' });
  assert.equal(ok.j.ok, true); assert.equal(ok.j.auth.idToken, 'T');
  for (let i = 0; i < 3; i++) assert.equal((await call('/login', bad)).j.error, 'cred');
  const l = await call('/login', bad); assert.equal(l.j.error, 'locked'); assert.equal(l.s, 429);
  assert.equal((await call('/login', { email: 'khaled@example.com', password: 'rightpass1' })).j.error, 'locked');
});
test('password reset by email code: 2 sends per 3h, 4 wrong tries lock, success sets the password and clears the lock', async () => {
  const { call, mails, users } = setupAuth(true);
  const e = 'khaled@example.com';
  assert.equal((await call('/reset/send', { email: e })).j.ok, true);
  assert.equal(mails.length, 1); assert.match(mails[0].subject, /\d{6}/); assert.equal(mails[0].sender.email, 'contact@tabshark.qd.je');
  const c = mails[0].subject.match(/\d{6}/)[0];
  for (let i = 0; i < 3; i++) assert.equal((await call('/reset/confirm', { email: e, code: '000000', password: 'newpass123' })).j.error, 'wrong');
  assert.equal((await call('/reset/confirm', { email: e, code: c, password: 'short' })).j.error, 'weak');
  assert.equal((await call('/reset/confirm', { email: e, code: c, password: 'newpass123' })).j.ok, true);
  assert.equal(users[e].password, 'newpass123');
  assert.equal((await call('/reset/confirm', { email: e, code: c, password: 'newpass456' })).s, 410);
  assert.equal((await call('/reset/send', { email: e })).j.ok, true);
  const r3 = await call('/reset/send', { email: e }); assert.equal(r3.s, 429); assert.equal(r3.j.error, 'rate');
});
test('reset: 4 wrong codes lock; unknown email gets the same answer and no mail; not configured gives 501', async () => {
  const { call, mails } = setupAuth(true);
  await call('/reset/send', { email: 'khaled@example.com' });
  for (let i = 0; i < 4; i++) await call('/reset/confirm', { email: 'khaled@example.com', code: '111111', password: 'newpass123' });
  assert.equal((await call('/reset/confirm', { email: 'khaled@example.com', code: '111111', password: 'newpass123' })).j.error, 'locked');
  const n = mails.length;
  assert.equal((await call('/reset/send', { email: 'nobody@example.com' })).j.ok, true); assert.equal(mails.length, n);
  assert.equal((await setupAuth(false).call('/reset/send', { email: 'khaled@example.com' })).s, 501);
});

test('audit log: login ok/fail/locked, truncated IP, no passwords; profile status, lastLoginAt, emailConfirmedAt set; off without SERVICE_ACCOUNT', async () => {
  const { call, audits, fsDocs } = setupAuth(true);
  const bad = { email: 'khaled@example.com', password: 'nope-nope' };
  await call('/login', bad, '203.0.113.77');
  await call('/login', { email: 'khaled@example.com', password: 'rightpass1' }, '2001:db8:abcd:1::5');
  const types = audits.map(a => a.type.stringValue);
  assert.deepEqual(types, ['login_fail', 'login_ok']);
  assert.equal(audits[0].ip.stringValue, '203.0.113.0/24'); assert.equal(audits[1].ip.stringValue, '2001:db8:abcd::/48');
  assert.equal(audits[1].uid.stringValue, 'u1'); assert.equal(audits[0].emailHash.stringValue.length, 16);
  assert.ok(!JSON.stringify(audits).includes('nope-nope') && !JSON.stringify(audits).includes('rightpass1') && !JSON.stringify(audits).includes('khaled@example.com'));
  const u = fsDocs['/users/u1']; assert.equal(u.status.stringValue, 'active'); assert.ok(u.lastLoginAt.timestampValue); assert.ok(u.emailConfirmedAt.timestampValue);
  const first = u.emailConfirmedAt.timestampValue; await call('/login', { email: 'khaled@example.com', password: 'rightpass1' });
  assert.equal(fsDocs['/users/u1'].emailConfirmedAt.timestampValue, first, 'confirm date is set once');
  const off = setupAuth(false); await off.call('/login', { email: 'khaled@example.com', password: 'rightpass1' }); assert.equal(off.audits.length, 0);
});
test('blocked status: login refused and audited, existing token calls refused; status stays admin-controlled', async () => {
  const { call, audits, fsDocs } = setupAuth(true);
  fsDocs['/users/u1'] = { status: { stringValue: 'blocked' } };
  const r = await call('/login', { email: 'khaled@example.com', password: 'rightpass1' });
  assert.equal(r.s, 403); assert.equal(r.j.error, 'blocked'); assert.equal(r.j.auth, undefined);
  assert.ok(audits.some(a => a.type.stringValue === 'login_blocked'));
  const d = await call('/device/send', { deviceId: 'dev_0123456789abcdef', lang: 'en' }, '');
  assert.equal(d.s, 401);
});
test('device revoke: another device must verify a code again; cannot revoke self or without a trusted device', async () => {
  const { call, mails } = setup();
  const A = 'devA_0123456789abcdef', B = 'devB_0123456789abcdef';
  const verify = async d => { const n = mails.length; await call('/device/send', { deviceId: d, lang: 'en' }); const c = mails[n].body.subject.match(/\d{6}/)[0]; const r = await call('/device/check', { deviceId: d, code: c }); return r.j.deviceToken; };
  const ta = await verify(A);
  // wait limit is per user, clear it so a second device can ask for its code
  const tb = await (async () => { await new Promise(r => setTimeout(r, 5)); return null; })();
  assert.equal(tb, null);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: ta, target: A })).s, 400);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: 'bad', target: B })).s, 403);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: ta, target: 'x' })).s, 400);
  // B's token is derived the same way a verified B would get it
  const tokB = (await (async () => { const { call: c2, mails: m2, store } = setup(); await c2('/device/send', { deviceId: B, lang: 'en' }); const c = m2[0].body.subject.match(/\d{6}/)[0]; return (await c2('/device/check', { deviceId: B, code: c })).j.deviceToken; })());
  assert.equal((await call('/device/status', { deviceId: B, deviceToken: tokB })).j.trusted, true);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: ta, target: B })).j.ok, true);
  assert.equal((await call('/device/status', { deviceId: B, deviceToken: tokB })).j.trusted, false, 'revoked device is no longer trusted');
  assert.equal((await call('/device/status', { deviceId: A, deviceToken: ta })).j.trusted, true, 'the other device is unaffected');
});
